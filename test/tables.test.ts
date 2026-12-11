import { readFileSync } from "fs";
import { describe, expect, it } from "vitest";
import { splitNote } from "../src/parser/note";
import { parseTableDirective, renderBlocks } from "../src/parser/render";
import { buildTextCards } from "../src/cards/build";
import { cellPlain, clozeSafe } from "../src/cards/table";
import { planSync } from "../src/sync/plan";
import { executeSync, type ExecRow } from "../src/sync/execute";
import { DEFAULT_SETTINGS } from "../src/types";
import { buildAnkiCss, TABLE_BACK_TEMPLATE, TABLE_FRONT_TEMPLATE } from "../src/anki/design";
import { ensureTableModel, updateModelDesigns } from "../src/anki/model";
import { FakeAnki } from "./fake-anki";

const rows = { mode: "rows" as const, reverse: false };
const ctx = (tables = rows) => ({ media: () => null, tables });
const opts = { noteTitle: "Tabellen", includeNoteTitle: true, stripTrailingColon: true, boldHints: true, maxHints: 6, parentOverview: true };
const build = (md: string, tables = rows) => buildTextCards(splitNote(md), ctx(tables), opts);
const SAMPLE = readFileSync("test/samples/Tabellen.md", "utf8");

describe("table directive", () => {
	it("parses mode, reverse and key column (also %% form)", () => {
		expect(parseTableDirective("<!--anki:table=rows,reverse,key=2-->")).toEqual({ mode: "rows", reverse: true, key: 2 });
		expect(parseTableDirective("%%anki:table = whole%%")).toEqual({ mode: "whole" });
		expect(parseTableDirective("<!-- anki:table=off -->")).toEqual({ mode: "off" });
		expect(parseTableDirective("<!--anki:table=rows+noreverse-->")).toEqual({ mode: "rows", reverse: false });
		expect(parseTableDirective("<!-- irgendein Kommentar -->")).toBeNull();
	});
	it("survives comment stripping in the note splitter", () => {
		const s = splitNote("# A\n<!--anki:table=whole-->\n| a | b |\n|---|---|\n| 1 | 2 |\n<!-- weg -->");
		expect(s[1].lines.join("\n")).toContain("anki:table=whole");
		expect(s[1].lines.join("\n")).not.toContain("weg");
	});
});

describe("rendering tables", () => {
	const md = ["| A | B |", "|---|---|", "| x | y |"];
	it("default without table options: plain table on the card (backwards compatible)", () => {
		const r = renderBlocks(md, { media: () => null });
		expect(r.html).toContain("<th>A</th>");
		expect(r.tables).toEqual([]);
	});
	it("rows mode captures the table instead of rendering it", () => {
		const r = renderBlocks(md, ctx());
		expect(r.html).toBe("");
		expect(r.tables).toEqual([{ index: 1, header: ["A", "B"], rows: [["x", "y"]], key: 0, reverse: false }]);
	});
	it("pads/truncates ragged rows, ignores alignment colons, keeps math with '|' intact", () => {
		const r = renderBlocks(["| A | B | C |", "|:--|:-:|--:|", "| 1 | 2 |", "| $|x|$ | 5 | 6 | 7 |"], ctx());
		expect(r.tables[0].rows).toEqual([["1", "2", ""], ["\\(|x|\\)", "5", "6"]]);
	});
	it("one-column tables and header-only tables stay plain", () => {
		expect(renderBlocks(["| A |", "|---|", "| x |"], ctx()).tables).toEqual([]);
		expect(renderBlocks(["| A | B |", "|---|---|"], ctx()).html).toContain("<table>");
	});
	it("bold inside cells does not leak into the heading's hints", () => {
		const r = renderBlocks(["- **Wichtig**", "| A | B |", "|---|---|", "| **x** | y |"], ctx());
		expect(r.bold).toEqual(["Wichtig"]);
		expect(r.tables[0].rows[0][0]).toBe("<b>x</b>");
	});
	it("directive applies to the next table only", () => {
		const r = renderBlocks(["<!--anki:table=whole-->", "| A | B |", "|---|---|", "| 1 | 2 |", "", "| C | D |", "|---|---|", "| 3 | 4 |"], ctx());
		expect(r.html).toContain("<th>A</th>");
		expect(r.tables.map((t) => t.header)).toEqual([["C", "D"]]);
		const stray = renderBlocks(["<!--anki:table=off-->", "Text dazwischen", "| A | B |", "|---|---|", "| 1 | 2 |"], ctx());
		expect(stray.tables).toHaveLength(1); // directive was not directly above the table
	});
});

describe("table cards (one row = one cloze note, one hidden cell per card)", () => {
	const { tableCards: tc, cards, issues } = build(SAMPLE);
	const grund = tc.filter((c) => c.context.includes("Elektrische Grundgrößen"));

	it("creates one note per row with one cloze per learnable column", () => {
		expect(grund.map((c) => c.title)).toEqual(["Spannung", "Strom", "Widerstand", "Leitwert"]);
		expect(grund.every((c) => c.clozeCount === 3)).toBe(true);
		const u = grund[0].textHtml;
		expect(u).toContain('<th class="key">Größe</th>');
		expect(u).toContain('<td class="key">Spannung</td>'); // key stays visible
		expect(u).toContain("<td>{{c1::\\(U\\)}}</td>");
		expect(u).toContain("<td>{{c2::V (Volt)}}</td>");
		expect(u).toContain("<td>{{c3::\\(U = R \\cdot I\\)}}</td>");
		expect(u).toContain("<thead>"); // column headers always visible
		expect(u.match(/<tr>/g)).toHaveLength(2); // header row + exactly this row
	});
	it("header shows the heading path like a normal card; review context ends at the section", () => {
		expect(grund[0].headerHtml).toContain('<span class="crumb">Tabellen</span>');
		expect(grund[0].headerHtml).toContain('<span class="crumb">Grundlagen</span>');
		expect(grund[0].headerHtml).toContain('<div class="card-title">Elektrische Grundgrößen</div>');
		expect(grund[0].context).toEqual(["Tabellen", "Grundlagen", "Elektrische Grundgrößen"]);
	});
	it("a section that only holds a table gets no empty heading card", () => {
		expect(cards.map((c) => c.title)).not.toContain("Elektrische Grundgrößen");
		expect(issues).toEqual([]);
	});
	it("a section with text AND a table keeps its text card without the table", () => {
		const zw = cards.find((c) => c.title === "Zweipol-Arten")!;
		expect(zw.backHtml).toContain("Energiefluss");
		expect(zw.backHtml).not.toContain("<table");
		expect(zw.hints).toEqual(["Energiefluss"]);
		expect(tc.filter((c) => c.context.includes("Zweipol-Arten")).map((c) => [c.title, c.clozeCount])).toEqual([["Aktiv", 1], ["Passiv", 1]]);
	});
	it("directive whole keeps the table on the heading card; off drops it", () => {
		expect(cards.find((c) => c.title === "Grenzfälle")!.backHtml).toContain("<table>");
		expect(tc.some((c) => c.context.includes("Grenzfälle"))).toBe(false);
		expect(tc.some((c) => c.context.includes("Verworfen"))).toBe(false);
		expect(cards.some((c) => c.title === "Verworfen")).toBe(false);
	});
	it("reverse + key=2: key column is the 2nd, key cell becomes the last cloze; dashes/empty are not learned", () => {
		const sp = tc.filter((c) => c.context.includes("Spezielle Tabellen"));
		expect(sp.map((c) => c.title)).toEqual(["Injektiv", "Surjektiv", "Bijektiv"]);
		expect(sp[0].textHtml).toContain('<td class="key">{{c3::Injektiv}}</td>'); // 2 learnable (Nr., Definition) + reverse
		expect(sp[0].textHtml).toContain("<td>{{c1::1}}</td>");
		expect(sp[0].clozeCount).toBe(3);
		expect(sp[2].textHtml).toContain("<td>–</td>"); // shown, not a cloze
		expect(sp[2].clozeCount).toBe(2); // Nr. + reverse key
	});
	it("global reverse option adds the key cloze to every row", () => {
		const r = build("# T\n| A | B |\n|---|---|\n| x | y |", { mode: "rows", reverse: true }).tableCards[0];
		expect(r.textHtml).toContain('<td class="key">{{c2::x}}</td>');
		expect(r.clozeCount).toBe(2);
	});
	it("rows without anything to learn produce no note", () => {
		expect(build("# T\n| A | B |\n|---|---|\n| x | – |\n| z |  |").tableCards).toHaveLength(0);
	});
	it("keys are stable per row, unique for duplicates, independent of row order", () => {
		const a = build("# T\n| A | B |\n|---|---|\n| x | 1 |\n| y | 2 |\n| x | 3 |").tableCards.map((c) => c.key);
		expect(a).toEqual(["T§tbl1§x", "T§tbl1§y", "T§tbl1§x#2"]);
		const swapped = build("# T\n| A | B |\n|---|---|\n| y | 2 |\n| x | 1 |").tableCards;
		expect(swapped.map((c) => c.key)).toEqual(["T§tbl1§y", "T§tbl1§x"]);
		expect(swapped[1].srcHash).toBe(build("# T\n| A | B |\n|---|---|\n| x | 1 |").tableCards[0].srcHash);
	});
	it("warns about very long cells (minimum information principle)", () => {
		const long = "wort ".repeat(30);
		const c = build(`# T\n| A | B |\n|---|---|\n| x | ${long} |`).tableCards[0];
		expect(c.warnings[0]).toMatch(/lang/);
	});
});

describe("cloze safety", () => {
	it("LaTeX '}}' and Anki's '::' / '{{' must not break the cloze", () => {
		expect(clozeSafe("\\(e^{-x^{2}}\\)")).toBe("\\(e^{-x^{2} }\\)");
		expect(clozeSafe("a::b")).toBe("a:&#8203;:b");
		expect(clozeSafe("\\(a::b\\)")).toBe("\\(a::b\\)"); // math keeps '::'
		expect(clozeSafe("x {{ y")).toBe("x { { y");
		const c = build("# T\n| A | B |\n|---|---|\n| f | $e^{-x^{2}}$ |").tableCards[0];
		expect(c.textHtml).toContain("{{c1::\\(e^{-x^{2} }\\)}}");
		// no premature terminator: exactly one cloze closing per cloze
		expect((c.textHtml.match(/\}\}/g) ?? []).length).toBe(1);
	});
	it("cellPlain strips markup and math delimiters", () => {
		expect(cellPlain("<b>A &amp; B</b> \\(x\\)")).toBe("A & B x");
	});
});

describe("sync of table rows", () => {
	const note = "# T\n| Begriff | Wert |\n|---|---|\n| a | 1 |\n| b | 2 |";
	const mk = (n: string) => build(n).tableCards;
	it("renaming only the key cell is recognised as the same row (no duplicate note)", () => {
		const first = mk(note);
		const recs = first.map((c, i) => ({ uid: "u" + i, key: c.key, kind: "table" as const, ankiNoteId: 100 + i, srcHash: c.srcHash, bodyHash: c.bodyHash, deck: "D", title: c.title, updated: 0 }));
		const plan = planSync(mk(note.replace("| a |", "| alpha |")), recs, new Set([100, 101]));
		expect(plan.rows.map((r) => r.status)).toEqual(["changed", "unchanged"]);
		expect(plan.rows[0].renamedFrom).toBe("T§tbl1§a");
		expect(plan.orphans).toEqual([]);
	});

	it("creates the cloze note type once and syncs rows end to end; edits update in place", async () => {
		const fake = new FakeAnki();
		const anki = fake.client();
		const send = async (cards = mk(note), recs: ReturnType<typeof Array.prototype.slice> = [] as never) => {
			const plan = planSync(cards, recs as never, new Set([...fake.notes.keys()]));
			const rowsX: ExecRow[] = plan.rows.filter((r) => r.enabled).map((r) => ({ card: r.card, status: r.status as "new", record: r.record }));
			return executeSync(anki, { rows: rowsX, orphansToDelete: [], existingRecords: recs as never, deck: "Uni::E", notePath: "T.md", noteTitle: "T", vaultName: "V", settings: DEFAULT_SETTINGS, media: new Map(), loadMedia: async () => new ArrayBuffer(0), now: () => 1 });
		};
		const r1 = await send();
		expect(r1.errors).toEqual([]);
		expect(r1.added).toBe(2);
		const model = fake.models.get("Obsidian Table")!;
		expect(model.cloze).toBe(true);
		expect(model.fields).toEqual(["Text", "Header", "Source", "OKey"]);
		expect(model.templates.Cloze).toEqual({ Front: TABLE_FRONT_TEMPLATE, Back: TABLE_BACK_TEMPLATE });
		expect(model.css).toBe(buildAnkiCss("indigo"));
		const n = [...fake.notes.values()][0];
		expect(n.model).toBe("Obsidian Table");
		expect(n.fields.Text).toContain("{{c1::1}}");
		expect(n.fields.Header).toContain("card-header");
		expect(n.fields.OKey).toMatch(/^[0-9a-f]{10}-[0-9a-f]{10}$/);

		const r2 = await send(mk(note.replace("| 2 |", "| 20 |")), r1.records);
		expect(r2.updated).toBe(1);
		expect(r2.added).toBe(0);
		expect(fake.notes.size).toBe(2);
		expect([...fake.notes.values()].some((x) => x.fields.Text.includes("{{c1::20}}"))).toBe(true);
	});

	it("design switch updates the table note type too; model creation tolerates existing types", async () => {
		const fake = new FakeAnki();
		const anki = fake.client();
		await expect(updateModelDesigns(anki, { text: "Obsidian Card", table: "Obsidian Table" }, "cabin")).rejects.toThrow(/existieren/);
		await ensureTableModel(anki, "Obsidian Table", "indigo");
		await ensureTableModel(anki, "Obsidian Table", "indigo"); // idempotent
		expect(await updateModelDesigns(anki, { text: "Obsidian Card", table: "Obsidian Table" }, "cabin")).toEqual(["Obsidian Table"]);
		expect(fake.models.get("Obsidian Table")!.css).toBe(buildAnkiCss("cabin"));
	});
});
