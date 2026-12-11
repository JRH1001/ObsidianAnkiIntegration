import { readFileSync } from "fs";
import { describe, expect, it } from "vitest";
import { splitNote } from "../src/parser/note";
import { renderBlocks, renderInline, findEmbedTargets, plainText } from "../src/parser/render";
import { buildTextCards } from "../src/cards/build";

const media = { media: (t: string) => ({ fileName: "n2a-" + t.replace(/\W/g, "") + ".png" }) };
const opts = { noteTitle: "N", includeNoteTitle: true, stripTrailingColon: true, boldHints: true, maxHints: 6, parentOverview: true };
const fixture = (f: string) => readFileSync("test/fixtures/" + f, "utf8");
const cardsOf = (f: string) => buildTextCards(splitNote(fixture(f)), media, { ...opts, noteTitle: f.replace(".md", "") });
const R = (md: string) => renderBlocks(md.split("\n"), media);

describe("splitNote", () => {
	it("finds headings nested inside list items and ignores tag lines", () => {
		const s = splitNote("#Tag #Mathe\n- pre\n## A:\n- x\n\t- ### B:\n\t\t- y\n  ### C");
		expect(s.map((x) => [x.level, x.title])).toEqual([[0, ""], [2, "A:"], [3, "B:"], [3, "C"]]);
		expect(s[0].lines.join("")).not.toContain("#Tag");
	});
	it("ignores '#' lines in fenced code and math blocks", () => {
		const s = splitNote("# A\n```py\n# not a heading\n```\n$$\n# nor this\n$$\n# B");
		expect(s.map((x) => x.title)).toEqual(["", "A", "B"]);
	});
	it("drops frontmatter and %% / <!-- --> comments (also multi-line)", () => {
		const s = splitNote("---\ntags: [a]\n---\n# A\ntext %%hidden%% more <!-- x -->\n%%\n# fake\n%%\nend");
		expect(s).toHaveLength(2);
		expect(s[1].lines.filter(Boolean)).toEqual(["text  more ", "end"]);
	});
	it("honours <!--anki:skip--> and strips block ids / closing hashes", () => {
		const s = splitNote("## A <!--anki:skip-->\n## B ^id-1\n## C ##");
		expect(s.slice(1).map((x) => [x.title, x.skip])).toEqual([["A", true], ["B", false], ["C", false]]);
	});
});

describe("renderBlocks", () => {
	it("converts math and escapes everything else", () => {
		expect(R("- a < b and $x<y$").html).toBe("<ul><li>a &lt; b and \\(x&lt;y\\)</li></ul>");
		expect(R("$$\na^2\n$$").html).toBe("<div>\\[a^2\\]</div>");
	});
	it("does not treat currency or math-internal characters as markup", () => {
		expect(R("costs 5$ and 7$ total").html).toBe("<div>costs 5$ and 7$ total</div>");
		expect(R("$a * b * c$").html).toContain("\\(a * b * c\\)");
		expect(R("k * a * b").html).not.toContain("<i>");
	});
	it("nests lists by indentation, tolerant to tabs/odd base indent", () => {
		expect(R("\t- a\n\t\t- b\n\t- c").html).toBe("<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul>");
	});
	it("attaches col-0 math to an empty bullet (real-world pattern)", () => {
		expect(R("\t- Text\n\t- \n$$\nx\n$$").html).toBe("<ul><li>Text</li><li>\\[x\\]</li></ul>");
	});
	it("collects bold, strips tags / block ids / wikilinks / links", () => {
		const r = R("- **Term** is [[Note|alias]] and [link](http://x) #formel ^abc");
		expect(r.bold).toEqual(["Term"]);
		expect(r.html).toBe("<ul><li><b>Term</b> is alias and link</li></ul>");
	});
	it("embeds images and warns for PDF++/missing/notes", () => {
		const r = R("- ![[a b.png|300]]\n- ![[doc.pdf#page=3&rect=1,2,3,4|x]]\n- ![[Other note]]");
		expect(r.html).toContain('<img src="n2a-abpng.png" width="300">');
		expect(r.warnings.filter((w) => w.includes("PDF++"))).toHaveLength(1);
		expect(r.warnings.some((w) => w.includes("Notiz"))).toBe(true);
		expect(findEmbedTargets("![[a b.png|300]] ![x](p/q%20r.jpg)")).toEqual(["a b.png", "p/q r.jpg"]);
	});
	it("renders tables, quotes, code", () => {
		expect(R("| a | b |\n|---|---|\n| 1 | 2 |").html).toContain("<th>a</th>");
		expect(R("> [!note] Titel\n> text").html).toBe("<blockquote><b>Titel</b><br>text</blockquote>");
		expect(R("```js\nif (a<b) {}\n```").html).toBe("<pre><code>if (a&lt;b) {}</code></pre>");
	});
	it("headings: inline math survives, plainText is clean", () => {
		expect(renderInline("Satz von $\\pi$")).toBe("Satz von \\(\\pi\\)");
		expect(plainText("**Fett** [[a|b]] `x`")).toBe("Fett b `x`");
	});
});

describe("real notes (fixtures)", () => {
	it("Zweipole: hierarchy, hints, no tags/block ids leaking", () => {
		const { cards } = cardsOf("Zweipole.md");
		const def = cards.find((c) => c.title === "Definition")!;
		expect(def.hints).toEqual(["Torbedingung", "Eintore"]);
		expect(def.frontHtml).toContain("(Torbedingung, Eintore)");
		expect(def.backHtml).not.toMatch(/\^Torbedingung|#formel/);
		const stat = cards.find((c) => c.title === "Statischer Widerstand")!;
		expect(stat.context).toEqual(["Zweipole", "Widerstand", "Resestiver Zweipole", "Beschreibung"]);
		const lin = cards.find((c) => c.title === "Lineare Zweipole")!;
		expect(lin.backHtml).not.toContain("ˆSuperpositionsprinzip");
		expect(cards.every((c) => !/#Zusammenfassung|#E-Technik/.test(c.frontHtml + c.backHtml))).toBe(true);
		expect(cards.filter((c) => c.images.length).map((c) => c.title)).toEqual(["Idealer Quelle", "Kurzschluss"]);
	});
	it("Funktionen: list-nested headings become cards; PDF++ sections are reported, not silent", () => {
		const { cards, issues } = cardsOf("Funktionen.md");
		expect(cards.map((c) => c.title)).toEqual(["Funktion", "Wertemenge", "Injektiv", "Surjektiv", "Bijektiv", "Umkehrfunktion", "Urbildfunktion", "Komposition"]);
		expect(cards.find((c) => c.title === "Urbildfunktion")!.context).toEqual(["Funktionen", "Umkehrfunktion"]);
		expect(issues).toHaveLength(2);
		expect(issues[0]).toContain("Regeln");
	});
	it("Summen: multi-line $$ blocks inside bullets stay intact", () => {
		const { cards } = cardsOf("Summen.md");
		const d = cards.find((c) => c.title === "Allgemeine Definition")!;
		expect(d.backHtml).toContain("\\[\\sum_{i=m}");
		expect(cards.find((c) => c.title === "geometrische Summe")!.context).toEqual(["Summen", "Allgemeine Definition"]);
		expect(cards.find((c) => c.title === "Doppelsummen")!.backHtml).toContain("\\sum_{j=1}^{n}\\sum_{k=j}^{n}");
	});
	it("Mengen: text before the first heading is a preamble card, disabled by default", () => {
		const { cards } = cardsOf("Mengen.md");
		expect(cards[0].defaultEnabled).toBe(false);
		expect(cards.slice(1).every((c) => c.defaultEnabled)).toBe(true);
	});
	it("Differenziation: image is embedded; duplicate keys get suffixes", () => {
		const { cards } = cardsOf("Differenziation.md");
		expect(cards.find((c) => c.title === "Grenzwert")!.images).toHaveLength(1);
		const dup = buildTextCards(splitNote("# A\n- x\n# A\n- y"), media, opts).cards;
		expect(dup.map((c) => c.key)).toEqual(["A", "A#2"]);
	});
	it("every fixture builds cards deterministically (stable hashes)", () => {
		for (const f of ["Mengen", "Differenziation", "Funktionen", "Summen", "Groessen", "Gleichstromschaltungen", "Zweipole"]) {
			const a = cardsOf(f + ".md").cards.map((c) => c.srcHash);
			const b = cardsOf(f + ".md").cards.map((c) => c.srcHash);
			expect(a).toEqual(b);
			expect(a.length).toBeGreaterThan(2);
		}
	});
});

describe("Oberthemen (headings without own content)", () => {
	it("become overview cards listing their direct sub-headings", () => {
		const { cards } = buildTextCards(splitNote("# Arten:\n## Aktiv:\n- a\n## Passiv:\n- b\n### Tief\n- c"), media, opts);
		expect(cards.map((c) => c.title)).toEqual(["Arten", "Aktiv", "Passiv", "Tief"]);
		expect(cards[0].overview).toBe(true);
		expect(cards[0].backHtml).toBe("<ul><li>Aktiv</li><li>Passiv</li></ul>");
		expect(cards[0].hints).toEqual([]);
		expect(cards[1].overview).toBeFalsy();
	});
	it("can be switched off, and an own body always wins over the overview", () => {
		const off = buildTextCards(splitNote("# A\n## B\n- x"), media, { ...opts, parentOverview: false }).cards;
		expect(off.map((c) => c.title)).toEqual(["B"]);
		const own = buildTextCards(splitNote("# A\n- eigener Text\n## B\n- x"), media, opts).cards;
		expect(own[0].overview).toBeFalsy();
		expect(own[0].backHtml).toContain("eigener Text");
	});
	it("skipped sub-headings are not listed; a lone skipped child yields no card", () => {
		const { cards } = buildTextCards(splitNote("# A\n## B <!--anki:skip-->\n- x\n## C\n- y"), media, opts);
		expect(cards[0].backHtml).toBe("<ul><li>C</li></ul>");
		expect(buildTextCards(splitNote("# A\n## B <!--anki:skip-->\n- x"), media, opts).cards).toHaveLength(0);
	});
	it("a changed child list marks the overview card as changed (hash)", () => {
		const a = buildTextCards(splitNote("# A\n## B\n- x"), media, opts).cards[0];
		const b = buildTextCards(splitNote("# A\n## B\n- x\n## C\n- y"), media, opts).cards[0];
		expect(a.srcHash).not.toBe(b.srcHash);
		expect(a.key).toBe(b.key);
	});
});
