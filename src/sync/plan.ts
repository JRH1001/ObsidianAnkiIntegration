import type { Card, SyncRecord } from "../types";

export type Status = "new" | "changed" | "unchanged" | "recreate";

export interface PlanRow {
	card: Card;
	status: Status;
	record?: SyncRecord;
	enabled: boolean;
	/** Set when the card was matched to an old record under a different key (heading renamed/moved). */
	renamedFrom?: string;
}

export interface Plan {
	rows: PlanRow[];
	/** Cards that exist in Anki but no longer in the note. */
	orphans: SyncRecord[];
}

function uniqueBy<T>(items: T[], key: (t: T) => string): Map<string, T | null> {
	const m = new Map<string, T | null>();
	for (const it of items) {
		const k = key(it);
		m.set(k, m.has(k) ? null : it); // null = ambiguous
	}
	return m;
}

/**
 * Matches the cards freshly built from the note against what was synced before.
 *  1. same key                       -> same card
 *  2. same content, different key    -> renamed / moved heading (only if unambiguous)
 *  3. leftover records               -> orphans (never deleted automatically)
 */
export function planSync(cards: Card[], records: SyncRecord[], existingIds: Set<number>): Plan {
	const byKey = new Map(records.map((r) => [r.key, r]));
	const claimed = new Set<SyncRecord>();
	const matched = new Map<Card, SyncRecord>();

	for (const c of cards) {
		const r = byKey.get(c.key);
		if (r && r.kind === c.kind && !claimed.has(r)) {
			matched.set(c, r);
			claimed.add(r);
		}
	}

	const freeCards = cards.filter((c) => !matched.has(c));
	const freeRecs = records.filter((r) => !claimed.has(r));
	const cardsByHash = uniqueBy(freeCards, (c) => c.kind + c.bodyHash);
	const recsByHash = uniqueBy(freeRecs, (r) => r.kind + r.bodyHash);
	const renamed = new Map<Card, string>();
	for (const c of freeCards) {
		const k = c.kind + c.bodyHash;
		const r = recsByHash.get(k);
		if (r && cardsByHash.get(k) === c) {
			matched.set(c, r);
			claimed.add(r);
			renamed.set(c, r.key);
		}
	}

	const rows: PlanRow[] = cards.map((card) => {
		const record = matched.get(card);
		let status: Status;
		if (!record) status = "new";
		else if (!existingIds.has(record.ankiNoteId)) status = "recreate";
		else if (record.srcHash !== card.srcHash || renamed.has(card)) status = "changed";
		else status = "unchanged";
		return {
			card,
			status,
			record,
			renamedFrom: renamed.get(card),
			enabled: card.defaultEnabled && status !== "unchanged",
		};
	});

	return { rows, orphans: records.filter((r) => !claimed.has(r)) };
}
