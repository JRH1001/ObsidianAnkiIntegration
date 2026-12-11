/** Pure deck-list logic for the deck picker (no Obsidian imports, unit-tested). */

export const DECK_SEP = "::";

export interface DeckNode {
	name: string;
	path: string;
	children: DeckNode[];
	/** Number of descendants (sub-decks, any depth). */
	count: number;
}

const cmp = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

export function normalizeDeckPath(s: string): string {
	return s
		.split(DECK_SEP)
		.map((p) => p.replace(/[\u0000-\u001f]/g, "").trim().replace(/\s+/g, " "))
		.filter(Boolean)
		.join(DECK_SEP);
}

export const leafOf = (path: string) => path.split(DECK_SEP).pop() ?? path;

export function ancestorsOf(path: string): string[] {
	const parts = path.split(DECK_SEP);
	return parts.slice(0, -1).map((_, i) => parts.slice(0, i + 1).join(DECK_SEP));
}

export function findExisting(names: string[], path: string): string | null {
	const l = path.toLowerCase();
	return names.find((n) => n.toLowerCase() === l) ?? null;
}

export function buildTree(names: string[]): DeckNode[] {
	const roots: DeckNode[] = [];
	const byPath = new Map<string, DeckNode>();
	for (const name of [...new Set(names)]) {
		const parts = name.split(DECK_SEP);
		let level = roots;
		parts.forEach((part, i) => {
			const path = parts.slice(0, i + 1).join(DECK_SEP);
			let node = byPath.get(path);
			if (!node) {
				node = { name: part, path, children: [], count: 0 };
				byPath.set(path, node);
				level.push(node);
			}
			level = node.children;
		});
	}
	const finish = (nodes: DeckNode[]): number => {
		nodes.sort((a, b) => cmp(a.name, b.name));
		let total = 0;
		for (const n of nodes) {
			n.count = finish(n.children);
			total += 1 + n.count;
		}
		return total;
	};
	finish(roots);
	return roots;
}

export interface TreeRow {
	node: DeckNode;
	depth: number;
}

/** Rows currently visible given the set of expanded paths. */
export function visibleRows(roots: DeckNode[], expanded: Set<string>): TreeRow[] {
	const out: TreeRow[] = [];
	const walk = (nodes: DeckNode[], depth: number) => {
		for (const node of nodes) {
			out.push({ node, depth });
			if (node.children.length && expanded.has(node.path)) walk(node.children, depth + 1);
		}
	};
	walk(roots, 0);
	return out;
}

export function allBranchPaths(roots: DeckNode[]): string[] {
	const out: string[] = [];
	const walk = (nodes: DeckNode[]) => nodes.forEach((n) => n.children.length && (out.push(n.path), walk(n.children)));
	walk(roots);
	return out;
}

export interface SearchHit {
	path: string;
	/** [start, end) ranges inside the full path that matched a search word. */
	ranges: [number, number][];
}

export function tokens(query: string): string[] {
	return query.toLowerCase().split(/\s+/).filter(Boolean);
}

/** Every word must occur in the full path; leaf matches rank first. */
export function searchDecks(names: string[], query: string, limit = 100): SearchHit[] {
	const toks = tokens(query);
	if (!toks.length) return [];
	const scored: { path: string; score: number; ranges: [number, number][] }[] = [];
	for (const path of names) {
		const low = path.toLowerCase();
		const leaf = leafOf(low);
		let score = 0;
		const ranges: [number, number][] = [];
		let ok = true;
		for (const t of toks) {
			const at = low.indexOf(t);
			if (at < 0) {
				ok = false;
				break;
			}
			score += leaf.startsWith(t) ? 3 : leaf.includes(t) ? 2 : 1;
			for (let i = low.indexOf(t); i >= 0; i = low.indexOf(t, i + t.length)) ranges.push([i, i + t.length]);
		}
		if (ok) scored.push({ path, score, ranges: mergeRanges(ranges) });
	}
	scored.sort((a, b) => b.score - a.score || a.path.length - b.path.length || cmp(a.path, b.path));
	return scored.slice(0, limit).map(({ path, ranges }) => ({ path, ranges }));
}

function mergeRanges(r: [number, number][]): [number, number][] {
	const s = [...r].sort((a, b) => a[0] - b[0]);
	const out: [number, number][] = [];
	for (const x of s) {
		const last = out[out.length - 1];
		if (last && x[0] <= last[1]) last[1] = Math.max(last[1], x[1]);
		else out.push([x[0], x[1]]);
	}
	return out;
}

export interface CreateOption {
	path: string;
	/** Parent the deck would be created under (null = top level). */
	parent: string | null;
}

/** "Create new deck" suggestions for what the user typed. */
export function creationOptions(names: string[], query: string, selected: string | null): CreateOption[] {
	const q = normalizeDeckPath(query);
	if (!q) return [];
	const out: CreateOption[] = [];
	if (!findExisting(names, q)) out.push({ path: q, parent: null });
	if (selected && !q.includes(DECK_SEP)) {
		const child = `${selected}${DECK_SEP}${q}`;
		if (!findExisting(names, child)) out.push({ path: child, parent: selected });
	}
	return out;
}

export function pushRecent(list: string[], deck: string, max = 6): string[] {
	return [deck, ...list.filter((d) => d.toLowerCase() !== deck.toLowerCase())].slice(0, max);
}
