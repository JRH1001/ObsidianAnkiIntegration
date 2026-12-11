import { describe, expect, it } from "vitest";
import { planSync } from "../src/sync/plan";
import type { Card, SyncRecord } from "../src/types";

const card = (key: string, body: string, src = body, kind: "text" | "io" = "text"): Card =>
	({ kind, key, title: key, context: [], bodyHash: body, srcHash: src, defaultEnabled: true, warnings: [], sourceHeading: null } as unknown as Card);
const rec = (key: string, body: string, id: number, src = body, kind: "text" | "io" = "text"): SyncRecord =>
	({ uid: "u" + id, key, kind, ankiNoteId: id, srcHash: src, bodyHash: body, deck: "D", title: key, updated: 0 });

describe("planSync", () => {
	const all = new Set([1, 2, 3, 4]);
	it("classifies new / unchanged / changed / recreate", () => {
		const p = planSync(
			[card("a", "A"), card("b", "B", "B2"), card("c", "C"), card("d", "D")],
			[rec("a", "A", 1), rec("b", "B", 2, "B"), rec("d", "D", 99)],
			all
		);
		expect(p.rows.map((r) => r.status)).toEqual(["unchanged", "changed", "new", "recreate"]);
		expect(p.rows.map((r) => r.enabled)).toEqual([false, true, true, true]);
		expect(p.orphans).toHaveLength(0);
	});
	it("detects a renamed heading by identical content and keeps the Anki note", () => {
		const p = planSync([card("Neu", "BODY", "S2")], [rec("Alt", "BODY", 1, "S1")], all);
		expect(p.rows[0].status).toBe("changed");
		expect(p.rows[0].renamedFrom).toBe("Alt");
		expect(p.rows[0].record?.ankiNoteId).toBe(1);
		expect(p.orphans).toHaveLength(0);
	});
	it("never guesses on ambiguous content: duplicates stay new + orphan", () => {
		const p = planSync([card("x1", "SAME"), card("x2", "SAME")], [rec("o1", "SAME", 1), rec("o2", "SAME", 2)], all);
		expect(p.rows.map((r) => r.status)).toEqual(["new", "new"]);
		expect(p.orphans).toHaveLength(2);
	});
	it("removed headings become orphans; kinds never cross-match", () => {
		const p = planSync([card("a", "A", "A", "io")], [rec("a", "A", 1, "A", "text"), rec("gone", "G", 2)], all);
		expect(p.rows[0].status).toBe("new");
		expect(p.orphans.map((o) => o.key)).toEqual(["a", "gone"]);
	});
});
