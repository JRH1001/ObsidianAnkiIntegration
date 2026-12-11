import { describe, expect, it } from "vitest";
import {
	allBranchPaths, ancestorsOf, buildTree, creationOptions, findExisting, leafOf,
	normalizeDeckPath, pushRecent, searchDecks, visibleRows,
} from "../src/ui/deckTree";

const DECKS = [
	"Default", "Uni", "Uni::Mathe", "Uni::Mathe::HM1", "Uni::Mathe::HM2", "Uni::Mathe::HM10",
	"Uni::Mathe::HM1::Übungen", "Uni::E-Technik", "Uni::E-Technik::Zweipole", "Uni::Physik::Mechanik",
	"Sprachen::Englisch::Vokabeln", "Sprachen::Spanisch::Vokabeln", "Sprachen::Spanisch::Grammatik",
];

describe("deck tree", () => {
	const roots = buildTree(DECKS);
	it("builds the hierarchy, natural-sorted, with implicit parents and descendant counts", () => {
		expect(roots.map((r) => r.name)).toEqual(["Default", "Sprachen", "Uni"]);
		const uni = roots[2];
		expect(uni.children.map((c) => c.name)).toEqual(["E-Technik", "Mathe", "Physik"]); // "Physik" has no own deck entry
		const mathe = uni.children[1];
		expect(mathe.children.map((c) => c.name)).toEqual(["HM1", "HM2", "HM10"]); // numeric order, not HM1,HM10,HM2
		expect(mathe.count).toBe(4);
		expect(uni.count).toBe(9);
	});
	it("only shows children of expanded nodes (a collapsed tree stays short)", () => {
		expect(visibleRows(roots, new Set()).map((r) => r.node.path)).toEqual(["Default", "Sprachen", "Uni"]);
		const rows = visibleRows(roots, new Set(["Uni", "Uni::Mathe"]));
		expect(rows.map((r) => [r.node.name, r.depth])).toEqual([
			["Default", 0], ["Sprachen", 0], ["Uni", 0], ["E-Technik", 1], ["Mathe", 1], ["HM1", 2], ["HM2", 2], ["HM10", 2], ["Physik", 1],
		]);
		expect(allBranchPaths(roots)).toContain("Sprachen::Spanisch");
	});
	it("path helpers", () => {
		expect(ancestorsOf("A::B::C")).toEqual(["A", "A::B"]);
		expect(ancestorsOf("A")).toEqual([]);
		expect(leafOf("A::B::C")).toBe("C");
		expect(findExisting(DECKS, "uni::MATHE")).toBe("Uni::Mathe");
		expect(findExisting(DECKS, "Nope")).toBeNull();
	});
});

describe("deck search", () => {
	it("finds deep decks with few keystrokes, every word must match the full path", () => {
		expect(searchDecks(DECKS, "zwei").map((h) => h.path)).toEqual(["Uni::E-Technik::Zweipole"]);
		expect(searchDecks(DECKS, "span vok").map((h) => h.path)).toEqual(["Sprachen::Spanisch::Vokabeln"]);
		expect(searchDecks(DECKS, "uni::mathe::hm1").map((h) => h.path)).toEqual(["Uni::Mathe::HM1", "Uni::Mathe::HM10", "Uni::Mathe::HM1::Übungen"]);
		expect(searchDecks(DECKS, "xyz")).toEqual([]);
		expect(searchDecks(DECKS, "   ")).toEqual([]);
	});
	it("ranks leaf matches above ancestor matches, then shorter paths", () => {
		const r = searchDecks(DECKS, "mathe").map((h) => h.path);
		expect(r[0]).toBe("Uni::Mathe"); // leaf starts with "mathe"
		expect(r.indexOf("Uni::Mathe")).toBeLessThan(r.indexOf("Uni::Mathe::HM1"));
	});
	it("returns merged highlight ranges in full-path coordinates", () => {
		const [hit] = searchDecks(["Uni::Mathe::HM1"], "ma hm");
		expect(hit.ranges.map(([a, b]) => "Uni::Mathe::HM1".slice(a, b).toLowerCase())).toEqual(["ma", "hm"]);
		expect(searchDecks(["abcabc"], "abc ab")[0].ranges).toEqual([[0, 6]]); // overlapping/adjacent merged
	});
	it("caps the result list", () => {
		const many = Array.from({ length: 500 }, (_, i) => `D::Sub${i}`);
		expect(searchDecks(many, "sub", 100)).toHaveLength(100);
	});
});

describe("creating decks from the search box", () => {
	it("offers a top-level deck and a sub-deck of the current deck", () => {
		expect(creationOptions(DECKS, "Statistik", "Uni::Mathe")).toEqual([
			{ path: "Statistik", parent: null },
			{ path: "Uni::Mathe::Statistik", parent: "Uni::Mathe" },
		]);
	});
	it("a typed path with :: is taken literally; no sub-deck offer then", () => {
		expect(creationOptions(DECKS, " Uni :: Mathe :: Neu ", "Uni")).toEqual([{ path: "Uni::Mathe::Neu", parent: null }]);
	});
	it("never offers something that already exists (case-insensitive)", () => {
		expect(creationOptions(DECKS, "uni", null)).toEqual([]);
		expect(creationOptions(DECKS, "hm1", "Uni::Mathe")).toEqual([{ path: "hm1", parent: null }]);
		expect(creationOptions(DECKS, "", "Uni")).toEqual([]);
	});
	it("normalises sloppy input", () => {
		expect(normalizeDeckPath("  Uni ::   Mathe\t:: ")).toBe("Uni::Mathe");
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
