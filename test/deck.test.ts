import { describe, expect, it } from "vitest";
import {
	allBranchPaths, ancestorsOf, buildTree, creationOptions, findExisting, leafOf,
	normalizeDeckPath, pushRecent, searchDecks, visibleRows,
} from "../src/ui/deckTree";

const DECKS = [
	"Default", "Uni", "Uni::Maths", "Uni::Maths::HM1", "Uni::Maths::HM2", "Uni::Maths::HM10",
	"Uni::Maths::HM1::Exercises", "Uni::Electronics", "Uni::Electronics::Circuits", "Uni::Physics::Mechanics",
	"Languages::English::Vocabulary", "Languages::Spanish::Vocabulary", "Languages::Spanish::Grammar",
];

describe("deck tree", () => {
	const roots = buildTree(DECKS);
	it("builds the hierarchy, natural-sorted, with implicit parents and descendant counts", () => {
		expect(roots.map((r) => r.name)).toEqual(["Default", "Languages", "Uni"]);
		const uni = roots[2];
		expect(uni.children.map((c) => c.name)).toEqual(["Electronics", "Maths", "Physics"]); // "Physics" has no own deck entry
		const maths = uni.children[1];
		expect(maths.children.map((c) => c.name)).toEqual(["HM1", "HM2", "HM10"]); // numeric order, not HM1,HM10,HM2
		expect(maths.count).toBe(4);
		expect(uni.count).toBe(9);
	});
	it("only shows children of expanded nodes (a collapsed tree stays short)", () => {
		expect(visibleRows(roots, new Set()).map((r) => r.node.path)).toEqual(["Default", "Languages", "Uni"]);
		const rows = visibleRows(roots, new Set(["Uni", "Uni::Maths"]));
		expect(rows.map((r) => [r.node.name, r.depth])).toEqual([
			["Default", 0], ["Languages", 0], ["Uni", 0], ["Electronics", 1], ["Maths", 1], ["HM1", 2], ["HM2", 2], ["HM10", 2], ["Physics", 1],
		]);
		expect(allBranchPaths(roots)).toContain("Languages::Spanish");
	});
	it("path helpers", () => {
		expect(ancestorsOf("A::B::C")).toEqual(["A", "A::B"]);
		expect(ancestorsOf("A")).toEqual([]);
		expect(leafOf("A::B::C")).toBe("C");
		expect(findExisting(DECKS, "uni::MATHS")).toBe("Uni::Maths");
		expect(findExisting(DECKS, "Nope")).toBeNull();
	});
});

describe("deck search", () => {
	it("finds deep decks with few keystrokes, every word must match the full path", () => {
		expect(searchDecks(DECKS, "circ").map((h) => h.path)).toEqual(["Uni::Electronics::Circuits"]);
		expect(searchDecks(DECKS, "span voc").map((h) => h.path)).toEqual(["Languages::Spanish::Vocabulary"]);
		expect(searchDecks(DECKS, "uni::maths::hm1").map((h) => h.path)).toEqual(["Uni::Maths::HM1", "Uni::Maths::HM10", "Uni::Maths::HM1::Exercises"]);
		expect(searchDecks(DECKS, "xyz")).toEqual([]);
		expect(searchDecks(DECKS, "   ")).toEqual([]);
	});
	it("ranks leaf matches above ancestor matches, then shorter paths", () => {
		const r = searchDecks(DECKS, "maths").map((h) => h.path);
		expect(r[0]).toBe("Uni::Maths"); // leaf starts with "maths"
		expect(r.indexOf("Uni::Maths")).toBeLessThan(r.indexOf("Uni::Maths::HM1"));
	});
	it("returns merged highlight ranges in full-path coordinates", () => {
		const [hit] = searchDecks(["Uni::Maths::HM1"], "ma hm");
		expect(hit.ranges.map(([a, b]) => "Uni::Maths::HM1".slice(a, b).toLowerCase())).toEqual(["ma", "hm"]);
		expect(searchDecks(["abcabc"], "abc ab")[0].ranges).toEqual([[0, 6]]); // overlapping/adjacent merged
	});
	it("caps the result list", () => {
		const many = Array.from({ length: 500 }, (_, i) => `D::Sub${i}`);
		expect(searchDecks(many, "sub", 100)).toHaveLength(100);
	});
});

describe("creating decks from the search box", () => {
	it("offers a top-level deck and a sub-deck of the current deck", () => {
		expect(creationOptions(DECKS, "Statistics", "Uni::Maths")).toEqual([
			{ path: "Statistics", parent: null },
			{ path: "Uni::Maths::Statistics", parent: "Uni::Maths" },
		]);
	});
	it("a typed path with :: is taken literally; no sub-deck offer then", () => {
		expect(creationOptions(DECKS, " Uni :: Maths :: New ", "Uni")).toEqual([{ path: "Uni::Maths::New", parent: null }]);
	});
	it("never offers something that already exists (case-insensitive)", () => {
		expect(creationOptions(DECKS, "uni", null)).toEqual([]);
		expect(creationOptions(DECKS, "hm1", "Uni::Maths")).toEqual([{ path: "hm1", parent: null }]);
		expect(creationOptions(DECKS, "", "Uni")).toEqual([]);
	});
	it("normalises sloppy input", () => {
		expect(normalizeDeckPath("  Uni ::   Maths\t:: ")).toBe("Uni::Maths");
		expect(normalizeDeckPath("::::")).toBe("");
		expect(normalizeDeckPath("A  B")).toBe("A B");
	});
});

describe("recent decks", () => {
	it("most recent first, no case-insensitive duplicates, capped", () => {
		let r: string[] = [];
		for (const d of ["a", "b", "c", "A", "d", "e", "f", "g"]) r = pushRecent(r, d);
		expect(r).toEqual(["g", "f", "e", "d", "A", "c"]);
	});
});
