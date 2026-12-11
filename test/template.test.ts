import { readFileSync } from "fs";
import { expect, it } from "vitest";
import { splitNote } from "../src/parser/note";
import { buildTextCards } from "../src/cards/build";

it("the shipped template produces exactly the cards it promises and leaks no instructions", () => {
	const md = readFileSync("docs/note-template.md", "utf8");
	const { cards, tableCards } = buildTextCards(
		splitNote(md),
		{ media: (t) => ({ fileName: "n2a-" + t }), tables: { mode: "rows", reverse: false } },
		{ noteTitle: "Vorlage", includeNoteTitle: true, stripTrailingColon: true, boldHints: true, maxHints: 6, parentOverview: true }
	);
	expect(cards.map((c) => c.title)).toEqual(["Vorlage", "Oberthema", "Thema A", "Unterthema", "Thema B mit Bild", "Thema C mit Tabelle"]);
	expect(cards[0].defaultEnabled).toBe(false); // preamble
	const all = cards.map((c) => c.frontHtml + c.backHtml).join("");
	expect(all).not.toMatch(/REGELN|NICHT UNTERSTÜTZT|zusammenfassung|Fach|anki:skip|anki:table|Notizabschnitt/i);
	const [, ober, a, sub, img, tab] = cards;
	expect(ober.overview).toBe(true); // heading without own text -> sub-heading list, skipped section excluded
	expect(ober.backHtml).toBe("<ul><li>Thema A</li><li>Thema B mit Bild</li><li>Thema C mit Tabelle</li></ul>");
	expect(a.overview).toBeFalsy();
	expect(a.frontHtml).toContain("(Schlüsselbegriff)");
	expect(a.backHtml).toContain("\\[\\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}\\]");
	expect(sub.context).toEqual(["Vorlage", "Oberthema", "Thema A"]);
	expect(img.images).toHaveLength(1);
	expect(tab.backHtml).toContain("Text vor der Tabelle"); // text stays on the heading card …
	expect(tab.backHtml).not.toContain("<table"); // … the table became row cards
	expect(tableCards.map((c) => [c.title, c.clozeCount])).toEqual([["Spannung", 2], ["Strom", 2]]);
});
