/**
 * Markdown fragment -> Anki-flavoured HTML.
 *
 * Deliberately a small, predictable subset instead of a full CommonMark parser:
 * lists (any indentation), bold/italic/highlight/strike, code, tables, quotes,
 * LaTeX ($..$ -> \(..\), $$..$$ -> \[..\]), images, wikilinks (-> plain text).
 * Everything else is escaped, so the output is always safe HTML.
 */
import { escapeHtml, extOf, IMAGE_EXTS } from "../util";
import type { ImageRef } from "../types";

export interface MediaInfo {
	fileName: string;
}

export interface TableOptions {
	/** rows = one cloze note per table row; whole = keep the table on the heading card. */
	mode: "rows" | "whole";
	/** Also ask for the row key (hide key, show all other cells). */
	reverse: boolean;
}

export interface RenderContext {
	/** Resolve an embed target (as written in the note) to an Anki media file. */
	media(target: string): MediaInfo | null;
	/** Table handling; without it tables are rendered as plain tables on the card. */
	tables?: TableOptions;
}

/** A table that is turned into cards instead of being rendered (cells are final HTML). */
export interface ParsedTable {
	index: number;
	header: string[];
	rows: string[][];
	/** 0-based key column. */
	key: number;
	reverse: boolean;
}

export interface Rendered {
	html: string;
	images: ImageRef[];
	bold: string[];
	warnings: string[];
	tables: ParsedTable[];
}

export interface TableDirective {
	mode?: "rows" | "whole" | "off";
	reverse?: boolean;
	/** 1-based key column. */
	key?: number;
}

const TABLE_DIR = /^\s*(?:<!--|%%)\s*anki\s*:\s*table\s*=\s*([^>%]*?)\s*(?:-->|%%)\s*$/i;

/** `<!--anki:table=rows,reverse,key=2-->` (also `%%…%%`). */
export function parseTableDirective(line: string): TableDirective | null {
	const m = TABLE_DIR.exec(line);
	if (!m) return null;
	const d: TableDirective = {};
	for (const tok of m[1].toLowerCase().split(/[\s,+;]+/).filter(Boolean)) {
		if (tok === "rows" || tok === "whole" || tok === "off") d.mode = tok;
		else if (tok === "reverse") d.reverse = true;
		else if (tok === "noreverse") d.reverse = false;
		else {
			const k = /^key[=:]?(\d+)$/.exec(tok);
			if (k && Number(k[1]) > 0) d.key = Number(k[1]);
		}
	}
	return d;
}

type Token =
	| { t: "dm"; v: string }
	| { t: "im"; v: string }
	| { t: "code"; v: string }
	| { t: "pre"; v: string }
	| { t: "html"; v: string };

const TK_OPEN = "\uE000";
const TK_CLOSE = "\uE001";
const TK_RE = /\uE000(\d+)\uE001/g;
const TK_ONLY = /^\s*\uE000(\d+)\uE001\s*$/;

class Tokens {
	private list: Token[] = [];
	put(t: Token): string {
		this.list.push(t);
		return TK_OPEN + (this.list.length - 1) + TK_CLOSE;
	}
	get(i: number): Token {
		return this.list[i];
	}
	isPre(s: string): boolean {
		const m = TK_ONLY.exec(s);
		return !!m && this.list[Number(m[1])].t === "pre";
	}
	isDisplayMath(s: string): boolean {
		const m = TK_ONLY.exec(s);
		return !!m && this.list[Number(m[1])].t === "dm";
	}
	restore(s: string): string {
		return s.replace(TK_RE, (_, i) => {
			const t = this.list[Number(i)];
			switch (t.t) {
				case "dm":
					return "\\[" + escapeHtml(t.v) + "\\]";
				case "im":
					return "\\(" + escapeHtml(t.v) + "\\)";
				case "code":
					return "<code>" + escapeHtml(t.v) + "</code>";
				case "pre":
					return "<pre><code>" + escapeHtml(t.v) + "</code></pre>";
				default:
					return t.v;
			}
		});
	}
}

const EMBED = /!\[\[([^\]|]+?)(?:\|([^\]]*))?\]\]/g;
const MD_IMAGE = /!\[([^\]]*)\]\(\s*(<[^>]+>|[^)\s]+)(?:\s+"[^"]*")?\s*\)/g;
const INLINE_MATH = /(?<![\\$])\$(?![\s$])((?:\\.|[^$\\\n])+?)(?<![\s\\])\$(?!\d)/g;

/** Targets of all embeds in a note, normalised exactly like the renderer does. */
export function findEmbedTargets(md: string): string[] {
	const out = new Set<string>();
	for (const m of md.matchAll(EMBED)) out.add(normaliseTarget(m[1]));
	for (const m of md.matchAll(MD_IMAGE)) out.add(normaliseTarget(m[2]));
	return [...out];
}

export function normaliseTarget(raw: string): string {
	let t = raw.trim().replace(/^<|>$/g, "");
	t = t.split("#")[0];
	try {
		t = decodeURIComponent(t);
	} catch {
		/* keep raw */
	}
	return t;
}

// ---------------------------------------------------------------- plain text

/** Plain text of a heading / fragment (for breadcrumbs, keys, tags). */
export function plainText(raw: string): string {
	return raw
		.replace(/<!--[\s\S]*?-->|%%[\s\S]*?%%/g, "")
		.replace(/!\[\[[^\]]*\]\]/g, "")
		.replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, "$2")
		.replace(/\[\[([^\]]*)\]\]/g, (_, l: string) => linkLabel(l))
		.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(/\*\*|__|==|~~/g, "")
		.replace(/(^|\s)[*_]+(\S)/g, "$1$2")
		.replace(/(\S)[*_]+(?=\s|$)/g, "$1")
		.replace(/\s+/g, " ")
		.trim();
}

function linkLabel(l: string): string {
	const [path, head] = l.split("#");
	if (head) return head;
	return path.split("/").pop() ?? path;
}

// ------------------------------------------------------------------- inline

interface Acc {
	bold: string[];
	images: ImageRef[];
	warnings: string[];
}

const TAG = /(^|[ \t])#(?![0-9]+(?![\p{L}_/-]))[\p{L}\p{N}_/-]+/gu;

function inline(raw: string, tk: Tokens, acc: Acc): string {
	let s = raw;
	s = s.replace(/\s[\^ˆ][\w-]+\s*$/, ""); // trailing block id
	s = s.replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, "$2");
	s = s.replace(/\[\[([^\]]*)\]\]/g, (_, l: string) => linkLabel(l));
	s = s.replace(/\[([^\]]*)\]\((?!\s*\))[^)]*\)/g, "$1");
	s = s.replace(TAG, "$1");
	s = escapeHtml(s);
	s = s.replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, (_, inner: string) => {
		acc.bold.push(inner);
		return "<b>" + inner + "</b>";
	});
	s = s.replace(/__(?=\S)(.+?)(?<=\S)__/g, (_, inner: string) => {
		acc.bold.push(inner);
		return "<b>" + inner + "</b>";
	});
	s = s.replace(/(?<![*\w])\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?![*\w])/g, "<i>$1</i>");
	s = s.replace(/(?<![_\w])_(?=[^\s_])(.+?)(?<=[^\s_])_(?![_\w])/g, "<i>$1</i>");
	s = s.replace(/==(?=\S)(.+?)(?<=\S)==/g, "<mark>$1</mark>");
	s = s.replace(/~~(?=\S)(.+?)(?<=\S)~~/g, "<s>$1</s>");
	return s.replace(/[ \t]{2,}/g, " ").trim();
}

/** Renders a single inline fragment (used for headings). */
export function renderInline(raw: string): string {
	const tk = new Tokens();
	let s = raw;
	s = s.replace(/`([^`\n]+)`/g, (_, v: string) => tk.put({ t: "code", v }));
	s = s.replace(INLINE_MATH, (_, v: string) => tk.put({ t: "im", v }));
	const acc: Acc = { bold: [], images: [], warnings: [] };
	return tk.restore(inline(s, tk, acc).replace(/<\/?b>/g, ""));
}

// ------------------------------------------------------------------- blocks

interface Item {
	indent: number;
	ordered: boolean;
	parts: string[];
	kids: Item[];
}

const LIST = /^([ \t]*)([-*+]|\d+[.)])(?:[ \t]+(.*))?$/;

function cols(ws: string): number {
	let n = 0;
	for (const ch of ws) n += ch === "\t" ? 4 : 1;
	return n;
}

function extractFences(text: string, tk: Tokens): string {
	const lines = text.split("\n");
	const out: string[] = [];
	for (let i = 0; i < lines.length; i++) {
		const m = /^([ \t]*(?:(?:[-*+]|\d+[.)])[ \t]+)?)(`{3,}|~{3,})[^\n]*$/.exec(lines[i]);
		if (!m) {
			out.push(lines[i]);
			continue;
		}
		const body: string[] = [];
		let j = i + 1;
		while (j < lines.length && !new RegExp("^[ \\t]*" + m[2][0] + "{" + m[2].length + ",}[ \\t]*$").test(lines[j])) {
			body.push(lines[j]);
			j++;
		}
		const indent = Math.min(...body.filter((l) => l.trim()).map((l) => /^[ \t]*/.exec(l)![0].length), 1e9);
		const code = body.map((l) => l.slice(Number.isFinite(indent) && indent < 1e9 ? indent : 0)).join("\n");
		out.push(m[1] + tk.put({ t: "pre", v: code }));
		i = j;
	}
	return out.join("\n");
}

function embeds(text: string, ctx: RenderContext, tk: Tokens, acc: Acc): string {
	const handle = (rawTarget: string, alias: string | undefined, hasPdfFragment: boolean): string => {
		const target = normaliseTarget(rawTarget);
		const ext = extOf(target);
		if (ext === "pdf" || hasPdfFragment) {
			acc.warnings.push(`PDF-Einbettung übersprungen (PDF++ wird nicht unterstützt): ${target}`);
			return "";
		}
		if (IMAGE_EXTS.has(ext)) {
			if (/^https?:/i.test(target)) {
				acc.warnings.push(`Externes Bild nicht eingebettet: ${target}`);
				return "";
			}
			const m = ctx.media(target);
			if (!m) {
				acc.warnings.push(`Bild nicht gefunden: ${target}`);
				return "";
			}
			if (!acc.images.some((i) => i.fileName === m.fileName)) acc.images.push({ target, fileName: m.fileName });
			const w = alias && /^\d+(?:x\d+)?$/.test(alias.trim()) ? alias.trim().split("x")[0] : "";
			return tk.put({
				t: "html",
				v: `<img src="${escapeHtml(m.fileName)}"${w ? ` width="${w}"` : ""}>`,
			});
		}
		if (["mp3", "wav", "m4a", "ogg", "flac", "mp4", "webm", "mov", "mkv"].includes(ext)) {
			acc.warnings.push(`Audio/Video nicht unterstützt: ${target}`);
			return "";
		}
		acc.warnings.push(`Eingebettete Notiz/Datei nicht unterstützt: ${target}`);
		return "";
	};
	return text
		.replace(EMBED, (_, t: string, alias?: string) => handle(t, alias, /\.pdf#/i.test(t) || /#page=/i.test(t)))
		.replace(MD_IMAGE, (_, _alt: string, t: string) => handle(t, undefined, false));
}

function renderList(items: Item[], tk: Tokens, acc: Acc): string {
	let html = "";
	let i = 0;
	while (i < items.length) {
		const ordered = items[i].ordered;
		let j = i;
		const lis: string[] = [];
		while (j < items.length && items[j].ordered === ordered) {
			lis.push(renderItem(items[j], tk, acc));
			j++;
		}
		const body = lis.join("");
		if (body) html += `<${ordered ? "ol" : "ul"}>${body}</${ordered ? "ol" : "ul"}>`;
		i = j;
	}
	return html;
}

function renderItem(it: Item, tk: Tokens, acc: Acc): string {
	let inner = "";
	let prevDisplay = true;
	for (const p of it.parts) {
		const display = tk.isDisplayMath(p);
		const h = inline(p, tk, acc);
		if (!h) continue;
		if (inner && !display && !prevDisplay) inner += "<br>";
		inner += h;
		prevDisplay = display;
	}
	const kids = renderList(it.kids, tk, acc);
	if (!inner.trim() && !kids) return "";
	return `<li>${inner}${kids}</li>`;
}

function splitRow(r: string): string[] {
	return r
		.trim()
		.replace(/^\||\|$/g, "")
		.split(/(?<!\\)\|/)
		.map((c) => c.trim());
}
const isSepRow = (r: string) => /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(r);

function renderTable(rows: string[], tk: Tokens, acc: Acc): string {
	if (rows.length < 2 || !isSepRow(rows[1])) {
		return `<div>${rows.map((r) => inline(r, tk, acc)).join("<br>")}</div>`;
	}
	const head = splitRow(rows[0]).map((c) => `<th>${inline(c, tk, acc)}</th>`).join("");
	const body = rows
		.slice(2)
		.map((r) => `<tr>${splitRow(r).map((c) => `<td>${inline(c, tk, acc)}</td>`).join("")}</tr>`)
		.join("");
	return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

export function renderBlocks(lines: string[], ctx: RenderContext): Rendered {
	const tk = new Tokens();
	const acc: Acc = { bold: [], images: [], warnings: [] };

	let text = lines.join("\n");
	text = extractFences(text, tk);
	text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, v: string) => tk.put({ t: "dm", v: v.trim() }));
	text = text.replace(/`([^`\n]+)`/g, (_, v: string) => tk.put({ t: "code", v }));
	text = text.replace(INLINE_MATH, (_, v: string) => tk.put({ t: "im", v }));
	text = embeds(text, ctx, tk, acc);

	const out: string[] = [];
	const tables: ParsedTable[] = [];
	let pendingDir: TableDirective | null = null;
	let roots: Item[] = [];
	let stack: Item[] = [];
	let para: string[] = [];
	let blankSinceItem = false;

	const flushList = () => {
		if (roots.length) out.push(renderList(roots, tk, acc));
		roots = [];
		stack = [];
	};
	const flushPara = () => {
		if (para.length === 1 && tk.isPre(para[0])) {
			out.push(para[0].trim());
			para = [];
		} else if (para.length) {
			const html = para
				.map((p) => inline(p, tk, acc))
				.filter(Boolean)
				.join("<br>");
			if (html) out.push(`<div>${html}</div>`);
			para = [];
		}
	};

	const src = text.split("\n");
	/** Consumes the table starting at src[n]; returns the index of its last line. */
	const consumeTable = (n: number): number => {
		flushPara();
		const rows: string[] = [src[n]];
		while (n + 1 < src.length && /^\s*\|.*\|\s*$/.test(src[n + 1])) rows.push(src[++n]);
		const dirv = pendingDir as TableDirective | null;
		pendingDir = null;
		const mode = dirv?.mode ?? ctx.tables?.mode ?? "whole";
		if (mode === "off") return n;
		const valid = rows.length >= 3 && isSepRow(rows[1]);
		const header = valid ? splitRow(rows[0]) : [];
		if (mode === "rows" && valid && header.length >= 2) {
			const cellAcc: Acc = { bold: [], images: acc.images, warnings: acc.warnings }; // bold in table cells must not become heading hints
			const width = header.length;
			const body = rows.slice(2).map((r) => {
				const c = splitRow(r).map((x) => inline(x, tk, cellAcc));
				while (c.length < width) c.push("");
				return c.slice(0, width);
			});
			tables.push({
				index: tables.length + 1,
				header: header.map((h) => inline(h, tk, cellAcc)),
				rows: body,
				key: Math.min(Math.max((dirv?.key ?? 1) - 1, 0), width - 1),
				reverse: dirv?.reverse ?? ctx.tables?.reverse ?? false,
			});
			return n;
		}
		out.push(renderTable(rows, tk, acc));
		return n;
	};

	for (let n = 0; n < src.length; n++) {
		const line = src[n];
		if (!line.trim()) {
			flushPara();
			blankSinceItem = stack.length > 0;
			continue;
		}
		const dir = parseTableDirective(line);
		if (dir) {
			flushPara();
			pendingDir = dir;
			continue;
		}
		if (!/^\s*\|.*\|\s*$/.test(line)) pendingDir = null;

		if (/^\s*\|.*\|\s*$/.test(line) && n + 1 < src.length && isSepRow(src[n + 1])) {
			// a real table (header + separator) ends any list context, even without a blank line
			flushPara();
			flushList();
			blankSinceItem = false;
			n = consumeTable(n);
			continue;
		}

		const li = LIST.exec(line);
		if (li && !/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
			flushPara();
			const indent = cols(li[1]);
			while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
			const item: Item = {
				indent,
				ordered: /\d/.test(li[2]),
				parts: li[3] && li[3].trim() ? [li[3]] : [],
				kids: [],
			};
			if (stack.length) stack[stack.length - 1].kids.push(item);
			else roots.push(item);
			stack.push(item);
			blankSinceItem = false;
			continue;
		}
		if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
			flushPara();
			continue;
		}
		const ind = cols(/^[ \t]*/.exec(line)![0]);
		if (stack.length && (ind > stack[stack.length - 1].indent || !blankSinceItem)) {
			let target = stack[stack.length - 1];
			if (ind > 0) {
				for (let i = stack.length - 1; i >= 0; i--) {
					if (stack[i].indent < ind) {
						target = stack[i];
						break;
					}
				}
			}
			target.parts.push(line.trim());
			continue;
		}
		flushList();
		blankSinceItem = false;
		if (/^\s*>/.test(line)) {
			flushPara();
			const q: string[] = [line];
			while (n + 1 < src.length && /^\s*>/.test(src[n + 1])) q.push(src[++n]);
			const body = q
				.map((l) => l.replace(/^\s*>\s?/, ""))
				.map((l) => l.replace(/^\[![\w-]+\][+-]?\s*(.*)$/, (_m, title: string) => (title ? `**${title}**` : "")))
				.map((l) => inline(l, tk, acc))
				.filter(Boolean)
				.join("<br>");
			if (body) out.push(`<blockquote>${body}</blockquote>`);
			continue;
		}
		if (/^\s*\|.*\|\s*$/.test(line)) {
			n = consumeTable(n);
			continue;
		}
		para.push(line);
	}
	flushPara();
	flushList();

	return {
		tables: tables.map((t) => ({ ...t, header: t.header.map((c) => tk.restore(c)), rows: t.rows.map((r) => r.map((c) => tk.restore(c))) })),
		html: tk.restore(out.join("")).trim(),
		images: acc.images,
		bold: acc.bold.map((b) => tk.restore(b.replace(/<\/?[a-z]+>/g, "")).trim()).filter(Boolean),
		warnings: acc.warnings,
	};
}
