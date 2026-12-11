import { hashString, escapeHtml } from "../util";
import { plainText, renderBlocks, renderInline, type RenderContext } from "../parser/render";
import type { RawSection } from "../parser/note";
import type { IoCard, ImageRef, Rect, TableCard, TextCard } from "../types";
import { toOcclusion } from "../anki/io";
import { buildTableCards } from "./table";

export interface BuildOptions {
	noteTitle: string;
	includeNoteTitle: boolean;
	stripTrailingColon: boolean;
	boldHints: boolean;
	maxHints: number;
	/** Headings without own content become cards listing their sub-headings. */
	parentOverview: boolean;
}

export const SEP = " › ";
export const PREAMBLE_KEY = "§preamble";

function cleanTitle(raw: string, strip: boolean): string {
	return strip ? raw.replace(/[\s:：]+$/, "") : raw;
}

export function composeFront(context: string[], titleHtml: string, hints: string[]): string {
	const crumbs = context.map((c) => `<span class="crumb">${escapeHtml(c)}</span><span class="sep">›</span>`).join("");
	const bc = crumbs ? `<div class="breadcrumb">${crumbs}</div>` : "";
	const hint = hints.length ? `<div class="card-hint">(${hints.join(", ")})</div>` : "";
	return `<div class="card-header">${bc}<div class="card-title">${titleHtml}</div>${hint}</div>`;
}

export function composeHeader(context: string[], titleHtml: string): string {
	const ctx = context.map(escapeHtml);
	return `<div class="n2a-context">${[...ctx, titleHtml].join(SEP)}</div>`;
}

function uniqueHints(bold: string[], title: string, max: number): string[] {
	const seen = new Set<string>([title.toLowerCase()]);
	const out: string[] = [];
	for (const b of bold) {
		const k = b.toLowerCase();
		if (seen.has(k)) continue;
		seen.add(k);
		out.push(b);
		if (out.length >= max) break;
	}
	return out;
}

export interface BuildResult {
	cards: TextCard[];
	/** One cloze note per table row (tables in "rows" mode). */
	tableCards: TableCard[];
	/** Sections that produced no card although something was dropped (e.g. PDF++ embeds). */
	issues: string[];
}

interface Node {
	sec: RawSection;
	titleRaw: string;
	titlePlain: string;
	ancestors: string[];
	children: number[];
}

/**
 * One card per heading (handout 1:1).
 *  - heading with own content      -> back = that content
 *  - heading without own content   -> "overview" card, back = list of its direct sub-headings
 * The path of parent headings is shown above the title.
 */
export function buildTextCards(sections: RawSection[], ctx: RenderContext, o: BuildOptions): BuildResult {
	const cards: TextCard[] = [];
	const tableCards: TableCard[] = [];
	const issues: string[] = [];
	const used = new Map<string, number>();

	// pass 1: hierarchy
	const nodes: Node[] = [];
	const stack: { level: number; title: string; idx: number }[] = [];
	sections.forEach((sec, i) => {
		const isPre = sec.level === 0;
		const titleRaw = isPre ? o.noteTitle : cleanTitle(sec.title, o.stripTrailingColon);
		const titlePlain = plainText(titleRaw);
		let ancestors: string[] = [];
		if (!isPre) {
			while (stack.length && stack[stack.length - 1].level >= sec.level) stack.pop();
			ancestors = stack.map((x) => x.title);
			if (stack.length) nodes[stack[stack.length - 1].idx].children.push(i);
			stack.push({ level: sec.level, title: titlePlain, idx: i });
		}
		nodes.push({ sec, titleRaw, titlePlain, ancestors, children: [] });
	});

	// pass 2: cards
	for (const node of nodes) {
		const { sec, titleRaw, titlePlain, ancestors } = node;
		const isPre = sec.level === 0;
		if (sec.skip) continue;

		const r = renderBlocks(sec.lines, ctx);

		const context = isPre ? [] : o.includeNoteTitle ? [o.noteTitle, ...ancestors] : ancestors;
		const baseKey = isPre ? PREAMBLE_KEY : [...ancestors, titlePlain].join(SEP);
		const n = (used.get(baseKey) ?? 0) + 1;
		used.set(baseKey, n);
		const key = n === 1 ? baseKey : `${baseKey}#${n}`;
		const titleHtml = isPre ? escapeHtml(titlePlain) : renderInline(titleRaw);

		if (r.tables.length) {
			tableCards.push(
				...buildTableCards(r.tables, {
					headerHtml: composeFront(context, titleHtml, []),
					context,
					titlePlain,
					isPre,
					sectionKey: key,
					sourceHeading: isPre ? null : titlePlain,
				})
			);
		}

		let backHtml = r.html;
		let overview = false;
		if (!backHtml) {
			const kids = node.children.map((i) => nodes[i]).filter((k) => !k.sec.skip);
			if (o.parentOverview && kids.length) {
				backHtml = `<ul>${kids.map((k) => `<li>${renderInline(k.titleRaw)}</li>`).join("")}</ul>`;
				overview = true;
			} else {
				if (!r.tables.length) for (const w of r.warnings) issues.push(`„${titlePlain}“ ergibt keine Karte – ${w}`);
				continue;
			}
		}

		const hints = o.boldHints && !overview ? uniqueHints(r.bold, titlePlain, o.maxHints) : [];
		const frontHtml = composeFront(context, titleHtml, hints);

		cards.push({
			kind: "text",
			key,
			title: titlePlain,
			context,
			sourceHeading: isPre ? null : titlePlain,
			warnings: r.warnings,
			bodyHash: hashString(backHtml),
			srcHash: hashString(frontHtml + "\u0001" + backHtml),
			defaultEnabled: !isPre,
			frontHtml,
			backHtml,
			images: r.images,
			hints,
			overview,
		});
	}
	return { cards, tableCards, issues };
}

export interface IoSource {
	imageFile: string;
	imageVaultPath: string;
	imageHash: string;
}

export function ioKey(textCardKey: string, imageHash: string): string {
	return `${textCardKey}§io§${imageHash}`;
}

export function buildIoCard(
	parent: TextCard,
	img: IoSource,
	rects: Rect[],
	hideAll: boolean
): IoCard {
	const occlusion = toOcclusion(rects, hideAll);
	const titleHtml = escapeHtml(parent.title);
	const headerHtml = composeHeader(parent.context, titleHtml);
	return {
		kind: "io",
		key: ioKey(parent.key, img.imageHash),
		title: parent.title,
		context: parent.context,
		sourceHeading: parent.sourceHeading,
		warnings: [],
		bodyHash: hashString(img.imageHash + occlusion),
		srcHash: hashString(img.imageFile + "\u0001" + occlusion + "\u0001" + headerHtml),
		defaultEnabled: true,
		imageFile: img.imageFile,
		imageVaultPath: img.imageVaultPath,
		imageHash: img.imageHash,
		occlusion,
		hideAll,
		rects,
		headerHtml,
		backExtraHtml: "",
	};
}

/** True if the card body consists only of images (all of which became IO cards). */
export function isImageOnly(card: TextCard): boolean {
	const stripped = card.backHtml
		.replace(/<img[^>]*>/g, "")
		.replace(/<\/?(?:ul|ol|li|div|br)>/g, "")
		.trim();
	return card.images.length > 0 && stripped === "";
}

export type { ImageRef };
