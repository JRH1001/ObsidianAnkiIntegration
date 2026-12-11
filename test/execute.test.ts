import { describe, expect, it } from "vitest";
import { executeSync, type ExecInput, type ExecRow } from "../src/sync/execute";
import { planSync } from "../src/sync/plan";
import { splitNote } from "../src/parser/note";
import { buildIoCard, buildTextCards } from "../src/cards/build";
import { DEFAULT_SETTINGS, type Card } from "../src/types";
import { FakeAnki } from "./fake-anki";
import { readFileSync } from "fs";

const media = { media: (t: string) => ({ fileName: "obs-" + t.replace(/\W/g, "") + ".png" }) };
const opts = { noteTitle: "Zweipole", includeNoteTitle: true, stripTrailingColon: true, boldHints: true, maxHints: 6, parentOverview: true };
const build = (md: string) => buildTextCards(splitNote(md), media, opts).cards;

function input(over: Partial<ExecInput> & { rows: ExecRow[] }): ExecInput {
	return {
		orphansToDelete: [], existingRecords: [], deck: "Uni::Mathe", notePath: "Mathe/Zweipole.md", noteTitle: "Zweipole",
		vaultName: "My Vault", settings: DEFAULT_SETTINGS, media: new Map(), loadMedia: async () => new Uint8Array([1, 2, 3]).buffer, now: () => 42, ...over,
	};
}
const rowsOf = (cards: Card[], plan = planSync(cards, [], new Set())): ExecRow[] =>
	plan.rows.filter((r) => r.enabled).map((r) => ({ card: r.card, status: r.status as "new", record: r.record }));

describe("executeSync against a fake AnkiConnect", () => {
	const md = readFileSync("test/fixtures/Zweipole.md", "utf8");

	it("creates deck + own note type, adds every card with ID field, tags and backlink", async () => {
		const fake = new FakeAnki();
		const cards = build(md);
		const res = await executeSync(fake.client(), input({ rows: rowsOf(cards) }));
		const enabled = cards.filter((c) => c.defaultEnabled).length;
		expect(res.errors).toEqual([]);
		expect(res.added).toBe(enabled);
		expect(res.records).toHaveLength(enabled);
		expect(fake.decks.has("Uni::Mathe")).toBe(true);
		expect(fake.models.get("Obsidian Card")!.fields).toEqual(["Front", "Back", "Source", "OKey"]);
		const n = [...fake.notes.values()][0];
		expect(n.tags).toEqual(["obsidian::Zweipole"]);
		expect(n.fields.Source).toContain("obsidian://open?vault=My%20Vault&file=Mathe%2FZweipole.md");
		expect(n.fields.OKey).toMatch(/^[0-9a-f]{10}-[0-9a-f]{10}$/);
		expect(fake.calls.filter((c) => c === "addNote").length).toBe(enabled); // batched via multi
	});

	it("is idempotent: a second run changes nothing; an edit updates exactly one note in place", async () => {
		const fake = new FakeAnki();
		const anki = fake.client();
		const first = await executeSync(anki, input({ rows: rowsOf(build(md)) }));
		const ids = () => [...fake.notes.keys()].sort();
		const before = ids();

		const again = planSync(build(md), first.records, await anki.existingNoteIds(first.records.map((r) => r.ankiNoteId)));
		expect(again.rows.every((r) => r.status === "unchanged")).toBe(true);

		const edited = md.replace("Leitungsunterbrechung, idealer Isolator", "Unterbrechung der Leitung");
		const p2 = planSync(build(edited), first.records, new Set(first.records.map((r) => r.ankiNoteId)));
		expect(p2.rows.filter((r) => r.status === "changed").map((r) => r.card.title)).toEqual(["Leerlauf"]);
		const res = await executeSync(anki, input({ rows: rowsOf(build(edited), p2), existingRecords: first.records }));
		expect(res.updated).toBe(1);
		expect(res.added).toBe(0);
		expect(ids()).toEqual(before);
		expect([...fake.notes.values()].find((n) => n.fields.Front.includes("Leerlauf"))!.fields.Back).toContain("Unterbrechung der Leitung");
		expect(res.records.find((r) => r.key.endsWith("Leerlauf"))!.uid).toBe(first.records.find((r) => r.key.endsWith("Leerlauf"))!.uid);
	});

	it("recreates notes that were deleted in Anki and reports them as 'recreate'", async () => {
		const fake = new FakeAnki();
		const anki = fake.client();
		const first = await executeSync(anki, input({ rows: rowsOf(build(md)) }));
		const victim = first.records[0];
		fake.notes.delete(victim.ankiNoteId);
		const plan = planSync(build(md), first.records, await anki.existingNoteIds(first.records.map((r) => r.ankiNoteId)));
		expect(plan.rows.filter((r) => r.status === "recreate")).toHaveLength(1);
		const res = await executeSync(anki, input({ rows: rowsOf(build(md), plan), existingRecords: first.records }));
		expect(res.added).toBe(1);
		expect(res.records).toHaveLength(first.records.length);
		expect(res.records.find((r) => r.uid === victim.uid)!.ankiNoteId).not.toBe(victim.ankiNoteId);
	});

	it("isolates failures: one rejected note does not abort the batch", async () => {
		const fake = new FakeAnki();
		fake.failAdd = (f) => (f.Front?.includes("Leitwert") ? "boom" : null);
		const res = await executeSync(fake.client(), input({ rows: rowsOf(build(md)) }));
		expect(res.errors).toHaveLength(1);
		expect(res.errors[0]).toContain("Leitwert");
		expect(res.added).toBe(build(md).filter((c) => c.defaultEnabled).length - 1);
		expect(res.records.some((r) => r.key.endsWith("Leitwert"))).toBe(false); // failed card stays 'new' next time
	});

	it("deletes orphans only when asked and drops their records", async () => {
		const fake = new FakeAnki();
		const anki = fake.client();
		const first = await executeSync(anki, input({ rows: rowsOf(build(md)) }));
		const orphan = first.records[1];
		const keep = await executeSync(anki, input({ rows: [], existingRecords: first.records }));
		expect(keep.deleted).toBe(0);
		expect(fake.notes.has(orphan.ankiNoteId)).toBe(true);
		const del = await executeSync(anki, input({ rows: [], existingRecords: first.records, orphansToDelete: [orphan] }));
		expect(del.deleted).toBe(1);
		expect(fake.notes.has(orphan.ankiNoteId)).toBe(false);
		expect(del.records.some((r) => r.uid === orphan.uid)).toBe(false);
	});

	it("image occlusion: finds the LOCALISED stock note type, maps fields by position, uploads media", async () => {
		const fake = new FakeAnki(true); // "Bildverdeckung" / Verdeckung, Bild, Kopfzeile, Zusatz, Kommentare
		const parent = build("# Idealer Quelle\n- ![[bild.png]]")[0];
		const io = buildIoCard(parent, { imageFile: "obs-bildpng.png", imageVaultPath: "bild.png", imageHash: "h1" }, [{ x: 0.1, y: 0.2, w: 0.3, h: 0.1, group: 1 }], true);
		const res = await executeSync(fake.client(), input({ rows: [{ card: io, status: "new" }], media: new Map([["obs-bildpng.png", "bild.png"]]) }));
		expect(res.errors).toEqual([]);
		const n = [...fake.notes.values()][0];
		expect(n.model).toBe("Bildverdeckung");
		expect(n.fields.Verdeckung).toBe("{{c1::image-occlusion:rect:left=.1:top=.2:width=.3:height=.1:oi=1}}");
		expect(n.fields.Bild).toBe('<img src="obs-bildpng.png">');
		expect(n.fields.Kopfzeile).toContain("Idealer Quelle");
		expect(fake.media.get("obs-bildpng.png")).toBe(btoa(String.fromCharCode(1, 2, 3)));
		expect(res.records[0].io!.occlusion).toContain("image-occlusion");
	});

	it("gives a clear error when Anki has no Image Occlusion type", async () => {
		const fake = new FakeAnki();
		fake.models.delete("Bildverdeckung");
		const parent = build("# T\n- x")[0];
		const io = buildIoCard(parent, { imageFile: "f.png", imageVaultPath: "f.png", imageHash: "h" }, [{ x: 0, y: 0, w: 0.1, h: 0.1, group: 1 }], false);
		await expect(executeSync(fake.client(), input({ rows: [{ card: io, status: "new" }] }))).rejects.toThrow(/23\.10/);
	});

	it("uploads only media referenced by the cards being sent", async () => {
		const fake = new FakeAnki();
		const cards = build("# A\n- ![[one.png]]\n# B\n- ![[two.png]]");
		await executeSync(fake.client(), input({ rows: rowsOf([cards[0]]), media: new Map([["obs-onepng.png", "one.png"], ["obs-twopng.png", "two.png"]]) }));
		expect([...fake.media.keys()]).toEqual(["obs-onepng.png"]);
	});
});
