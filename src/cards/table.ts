/**
 * Table -> flashcards.
 *
 * Research summary (Wozniak's "20 rules", Anki forum "Generate cards from table"):
 *  - A whole table on one card is a "set"/enumeration: you cannot tell which cell failed and the
 *    scheduler cannot grade it (minimum information principle).
 *  - Best practice: keep the TABLE FORMAT as context, one row per card, exactly ONE cell hidden.
 *  - Cloze is the right tool: one Anki cloze note per row, each learnable cell its own cloze number;
 *    Anki buries sibling cards so the answers of one card are not leaked by another the same day.
 *  - The reverse direction (properties -> row key) is useful redundancy but doubles reviews: opt-in.
 */
import { hashString } from "../util";
import type { ParsedTable } from "../parser/render";
import type { TableCard } from "../types";

const TRIVIAL_CELL = /^(?:[-–—−/?]*|n\/?a)$/i;
const LONG_CELL = 90;

/** Plain text of a cell's HTML (for keys, emptiness and length checks). */
export function cellPlain(html: string): string {
	return html
		.replace(/\\[()[\]]/g, "")
		.replace(/<[^>]+>/g, "")
		.replace(/&nbsp;/g, " ")
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&amp;/g, "&")
		.replace(/\s+/g, " ")
		.trim();
}

/** Keeps cell content from terminating or splitting an Anki cloze ("}}", "{{" and "::" are syntax). */
export function clozeSafe(html: string): string {
	const fix = (s: string, plain: boolean) => {
		const o = s.replace(/\}\}/g, "} }").replace(/\{\{/g, "{ {");
		return plain ? o.replace(/::/g, ":&#8203;:") : o;
	};
	let out = "";
	let last = 0;
	for (const m of html.matchAll(/\\\(([\s\S]*?)\\\)|\\\[([\s\S]*?)\\\]/g)) {
		const at = m.index ?? 0;
		out += fix(html.slice(last, at), true) + fix(m[0], false);
		last = at + m[0].length;
	}
	return out + fix(html.slice(last), true);
}

export interface TableCtx {
	/** Card header (breadcrumb + title) as shown in Anki. */
	headerHtml: string;
	/** Breadcrumb above the section title (plain, incl. note title if enabled). */
	context: string[];
	titlePlain: string;
	isPre: boolean;
	sectionKey: string;
	sourceHeading: string | null;
}

export function buildTableCards(tables: ParsedTable[], p: TableCtx): TableCard[] {
	const cards: TableCard[] = [];
	const used = new Map<string, number>();

	for (const t of tables) {
		t.rows.forEach((row, ri) => {
			const keyPlain = cellPlain(row[t.key] ?? "");
			const learn: number[] = [];
			row.forEach((c, j) => {
				if (j !== t.key && !TRIVIAL_CELL.test(cellPlain(c))) learn.push(j);
			});
			if (!learn.length) return; // nothing to learn in this row

			const num = new Map(learn.map((j, i) => [j, i + 1]));
			let clozes = learn.length;
			const warnings: string[] = [];
			const tds = row
				.map((c, j) => {
					if (j === t.key) {
						if (t.reverse && !TRIVIAL_CELL.test(keyPlain)) return `<td class="key">{{c${++clozes}::${clozeSafe(c)}}}</td>`;
						return `<td class="key">${c}</td>`;
					}
					const n = num.get(j);
					if (n === undefined) return `<td>${c}</td>`; // empty / dash: shown, not learned
					const len = cellPlain(c).length;
					if (len > LONG_CELL && !warnings.length) {
						warnings.push(`Zelle in „${keyPlain || "Zeile " + (ri + 1)}“ ist lang (${len} Zeichen) – kürzer fassen oder auf mehrere Zeilen aufteilen`);
					}
					return `<td>{{c${n}::${clozeSafe(c)}}}</td>`;
				})
				.join("");
			const ths = t.header.map((h, j) => `<th${j === t.key ? ' class="key"' : ""}>${h}</th>`).join("");
			const textHtml = `<div class="n2a-table-wrap"><table class="n2a-table"><thead><tr>${ths}</tr></thead><tbody><tr>${tds}</tr></tbody></table></div>`;

			const base = `${p.sectionKey}§tbl${t.index}§${keyPlain || "#" + (ri + 1)}`;
			const n = (used.get(base) ?? 0) + 1;
			used.set(base, n);

			cards.push({
				kind: "table",
				key: n === 1 ? base : `${base}#${n}`,
				title: keyPlain || `Zeile ${ri + 1}`,
				context: p.isPre ? [] : [...p.context, p.titlePlain],
				sourceHeading: p.sourceHeading,
				warnings,
				// content-based: renaming only the key cell is recognised as the same row
				bodyHash: hashString(row.filter((_, j) => j !== t.key).join("\u0002")),
				srcHash: hashString(p.headerHtml + "\u0001" + textHtml),
				defaultEnabled: true,
				headerHtml: p.headerHtml,
				textHtml,
				clozeCount: clozes,
			});
		});
	}
	return cards;
}
