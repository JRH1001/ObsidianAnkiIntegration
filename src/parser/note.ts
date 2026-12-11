/**
 * Splits a note into sections by heading.
 *
 * Handles the messy reality of hand-written notes:
 *  - headings nested in list items ("- ### Heading", "\t- ## Heading")
 *  - YAML frontmatter, tag-only lines (#Tag #Tag), %% and <!-- --> comments
 *  - fenced code blocks and $$ math blocks that may contain "# ..." lines
 */

export interface RawSection {
	/** 0 = text before the first heading (preamble). */
	level: number;
	/** Raw heading text (markdown still inside), directives removed. */
	title: string;
	skip: boolean;
	line: number;
	lines: string[];
}

const HEADING = /^[ \t]*(?:(?:[-*+]|\d+[.)])[ \t]+)*(#{1,6})[ \t]+(\S.*?)[ \t]*$/;
const FENCE = /^[ \t]*(?:(?:[-*+]|\d+[.)])[ \t]+)?(`{3,}|~{3,})/;
const TAG_ONLY = /^[ \t]*(?:#[\p{L}\p{N}_/-]+[ \t]*)+$/u;
const SKIP_DIRECTIVE = /(?:<!--|%%)\s*anki\s*:\s*skip\s*(?:-->|%%)/gi;

interface CommentState {
	open: "%%" | "-->" | null;
}

/** Removes %%…%% and <!--…--> (also multi-line) from a line; keeps anki:skip. */
function stripComments(line: string, st: CommentState): string {
	let out = "";
	let i = 0;
	while (i < line.length) {
		if (st.open) {
			const end = line.indexOf(st.open, i);
			if (end === -1) return out;
			i = end + st.open.length;
			st.open = null;
			continue;
		}
		const pct = line.indexOf("%%", i);
		const html = line.indexOf("<!--", i);
		let next = -1;
		let kind: "%%" | "-->" = "%%";
		if (pct !== -1 && (html === -1 || pct < html)) {
			next = pct;
			kind = "%%";
		} else if (html !== -1) {
			next = html;
			kind = "-->";
		}
		if (next === -1) {
			out += line.slice(i);
			break;
		}
		const closerLen = kind === "%%" ? 2 : 3;
		const openLen = kind === "%%" ? 2 : 4;
		const end = line.indexOf(kind, next + openLen);
		const chunk = end === -1 ? line.slice(next) : line.slice(next, end + closerLen);
		if (/^(?:<!--|%%)\s*anki\s*:\s*(?:skip|table\s*=[^>%]*?)\s*(?:-->|%%)$/i.test(chunk)) {
			out += line.slice(i, next) + chunk;
			i = next + chunk.length;
			continue;
		}
		out += line.slice(i, next);
		if (end === -1) {
			st.open = kind;
			return out;
		}
		i = end + closerLen;
	}
	return out;
}

function cleanHeading(text: string): { title: string; skip: boolean } {
	let skip = false;
	let t = text.replace(SKIP_DIRECTIVE, () => {
		skip = true;
		return "";
	});
	t = t.replace(/[ \t]+#+[ \t]*$/, ""); // closing hashes
	t = t.replace(/\s[\^ˆ][\w-]+\s*$/, ""); // block id
	return { title: t.trim(), skip };
}

export function stripFrontmatter(md: string): string {
	return md.replace(/^\uFEFF?---[ \t]*\n[\s\S]*?\n(?:---|\.\.\.)[ \t]*(?:\n|$)/, "");
}

export function splitNote(markdown: string): RawSection[] {
	const md = stripFrontmatter(markdown.replace(/\r\n?/g, "\n"));
	const sections: RawSection[] = [{ level: 0, title: "", skip: false, line: 0, lines: [] }];
	let cur = sections[0];

	let fence: { ch: string; len: number } | null = null;
	let inMath = false;
	const cst: CommentState = { open: null };

	const lines = md.split("\n");
	for (let n = 0; n < lines.length; n++) {
		let line = lines[n];

		if (fence) {
			cur.lines.push(line);
			const m = /^[ \t]*(`{3,}|~{3,})[ \t]*$/.exec(line);
			if (m && m[1][0] === fence.ch && m[1].length >= fence.len) fence = null;
			continue;
		}
		if (inMath) {
			cur.lines.push(line);
			if ((line.match(/\$\$/g) ?? []).length % 2 === 1) inMath = false;
			continue;
		}

		line = stripComments(line, cst);
		if (cst.open && line.trim() === "") continue;

		const f = FENCE.exec(line);
		if (f) {
			fence = { ch: f[1][0], len: f[1].length };
			cur.lines.push(line);
			continue;
		}
		if ((line.match(/\$\$/g) ?? []).length % 2 === 1) {
			inMath = true;
			cur.lines.push(line);
			continue;
		}

		const h = HEADING.exec(line);
		if (h) {
			const { title, skip } = cleanHeading(h[2]);
			if (title) {
				cur = { level: h[1].length, title, skip, line: n + 1, lines: [] };
				sections.push(cur);
				continue;
			}
		}
		if (TAG_ONLY.test(line)) continue;
		cur.lines.push(line);
	}
	return sections;
}
