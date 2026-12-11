import type { AnkiClient } from "../anki/client";
import { ensureTableModel, ensureTextModel, findIoModel } from "../anki/model";
import { bytesToBase64, escapeHtml, hashString, newUid } from "../util";
import type { Card, IoCard, Settings, SyncRecord, TextCard } from "../types";
import type { Status } from "./plan";

export interface ExecRow {
	card: Card;
	status: Exclude<Status, "unchanged">;
	record?: SyncRecord;
	/** Edits made in the review list (apply to this export only). */
	override?: { front?: string; back?: string };
}

export interface ExecInput {
	rows: ExecRow[];
	orphansToDelete: SyncRecord[];
	existingRecords: SyncRecord[];
	deck: string;
	notePath: string;
	noteTitle: string;
	vaultName: string;
	settings: Settings;
	/** Anki media file name -> vault path. */
	media: Map<string, string>;
	loadMedia(vaultPath: string): Promise<ArrayBuffer>;
	onProgress?(done: number, total: number, label: string): void;
	now?: () => number;
}

export interface ExecResult {
	added: number;
	updated: number;
	deleted: number;
	errors: string[];
	records: SyncRecord[];
}

export function sanitizeTag(s: string): string {
	return s.replace(/::/g, "-").replace(/[\s"']+/g, "_").replace(/^_+|_+$/g, "");
}

export function backlinkHtml(vault: string, path: string, title: string): string {
	const href = `obsidian://open?vault=${encodeURIComponent(vault)}&file=${encodeURIComponent(path)}`;
	return `<a href="${href}">${escapeHtml(title)}</a>`;
}

function chunk<T>(a: T[], n: number): T[][] {
	const out: T[][] = [];
	for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n));
	return out;
}

export async function executeSync(anki: AnkiClient, inp: ExecInput): Promise<ExecResult> {
	const res: ExecResult = { added: 0, updated: 0, deleted: 0, errors: [], records: [...inp.existingRecords] };
	const now = inp.now ?? Date.now;
	const total = inp.rows.length + (inp.orphansToDelete.length ? 1 : 0);
	let done = 0;
	const tick = (label: string) => inp.onProgress?.(++done, total, label);

	const textRows = inp.rows.filter((r) => r.card.kind === "text");
	const tableRows = inp.rows.filter((r) => r.card.kind === "table");
	const ioRows = inp.rows.filter((r) => r.card.kind === "io");

	if (inp.rows.length) await anki.createDeck(inp.deck);
	if (textRows.length) await ensureTextModel(anki, inp.settings.textModelName, inp.settings.cardDesign);
	if (tableRows.length) await ensureTableModel(anki, inp.settings.tableModelName, inp.settings.cardDesign);
	const io = ioRows.length ? await findIoModel(anki, inp.settings.ioModelName) : null;

	// ---- media (only what the affected cards actually reference)
	const files = new Set<string>();
	for (const r of inp.rows) {
		if (r.card.kind === "io") files.add(r.card.imageFile);
		else {
			const c = r.card;
			const html =
				c.kind === "text"
					? (r.override?.back ?? c.backHtml) + (r.override?.front ?? c.frontHtml)
					: (r.override?.back ?? c.textHtml) + (r.override?.front ?? c.headerHtml);
			for (const m of html.matchAll(/<img[^>]+src="([^"]+)"/g)) files.add(m[1]);
		}
	}
	for (const f of files) {
		const vp = inp.media.get(f);
		if (!vp) continue;
		try {
			await anki.storeMediaFile(f, bytesToBase64(await inp.loadMedia(vp)));
		} catch (e) {
			res.errors.push(`Medien-Upload fehlgeschlagen (${f}): ${(e as Error).message}`);
		}
	}

	const tags = inp.settings.tagPrefix ? [`${inp.settings.tagPrefix}::${sanitizeTag(inp.noteTitle)}`] : [];
	const pathHash = hashString(inp.notePath).slice(0, 10);
	const source = inp.settings.backlink ? backlinkHtml(inp.vaultName, inp.notePath, inp.notePath.replace(/\.md$/, "")) : "";

	const fieldsFor = (row: ExecRow, uid: string): Record<string, string> => {
		const c = row.card;
		if (c.kind === "table") {
			return {
				Text: row.override?.back ?? c.textHtml,
				Header: row.override?.front ?? c.headerHtml,
				Source: source,
				OKey: `${pathHash}-${uid}`,
			};
		}
		if (c.kind === "text") {
			return {
				Front: row.override?.front ?? c.frontHtml,
				Back: row.override?.back ?? c.backHtml,
				Source: source,
				OKey: `${pathHash}-${uid}`,
			};
		}
		const f: Record<string, string> = {
			[io!.occlusion]: c.occlusion,
			[io!.image]: `<img src="${escapeHtml(c.imageFile)}">`,
		};
		if (io!.header) f[io!.header] = row.override?.front ?? c.headerHtml;
		if (io!.backExtra) f[io!.backExtra] = row.override?.back ?? c.backExtraHtml;
		return f;
	};
	const modelFor = (c: Card) => (c.kind === "text" ? inp.settings.textModelName : c.kind === "table" ? inp.settings.tableModelName : io!.name);
	const recordFor = (row: ExecRow, uid: string, noteId: number): SyncRecord => {
		const c = row.card;
		const rec: SyncRecord = {
			uid,
			key: c.key,
			kind: c.kind,
			ankiNoteId: noteId,
			srcHash: c.srcHash,
			bodyHash: c.bodyHash,
			deck: inp.deck,
			title: [...c.context.slice(1), c.title].join(" › "),
			updated: now(),
		};
		if (c.kind === "io") {
			rec.io = {
				imageFile: c.imageFile,
				imageVaultPath: c.imageVaultPath,
				imageHash: c.imageHash,
				occlusion: c.occlusion,
				hideAll: c.hideAll,
			};
		}
		return rec;
	};
	const upsert = (rec: SyncRecord, replaced?: SyncRecord) => {
		const i = res.records.findIndex((r) => r === replaced || r.uid === rec.uid);
		if (i >= 0) res.records[i] = rec;
		else res.records.push(rec);
	};

	// ---- create
	const toAdd = inp.rows.filter((r) => r.status === "new" || r.status === "recreate");
	for (const part of chunk(toAdd, 25)) {
		const uids = part.map((r) => r.record?.uid ?? newUid());
		const out = await anki.multi<number>(
			part.map((r, i) => ({
				action: "addNote",
				params: {
					note: {
						deckName: inp.deck,
						modelName: modelFor(r.card),
						fields: fieldsFor(r, uids[i]),
						tags,
						options: { allowDuplicate: true },
					},
				},
			}))
		);
		out.forEach((o, i) => {
			tick(part[i].card.title);
			if (o.ok && typeof o.value === "number") {
				res.added++;
				upsert(recordFor(part[i], uids[i], o.value), part[i].record);
			} else {
				res.errors.push(`„${part[i].card.title}“: ${o.ok ? "Anki hat keine Notiz-ID geliefert" : o.error}`);
			}
		});
	}

	// ---- update
	const toUpdate = inp.rows.filter((r) => r.status === "changed" && r.record);
	for (const part of chunk(toUpdate, 25)) {
		const out = await anki.multi(
			part.map((r) => ({
				action: "updateNoteFields",
				params: { note: { id: r.record!.ankiNoteId, fields: fieldsFor(r, r.record!.uid) } },
			}))
		);
		out.forEach((o, i) => {
			tick(part[i].card.title);
			if (o.ok) {
				res.updated++;
				upsert(recordFor(part[i], part[i].record!.uid, part[i].record!.ankiNoteId), part[i].record);
			} else {
				res.errors.push(`„${part[i].card.title}“: ${o.error}`);
			}
		});
	}

	// ---- delete orphans (opt-in)
	if (inp.orphansToDelete.length) {
		try {
			await anki.deleteNotes(inp.orphansToDelete.map((o) => o.ankiNoteId));
			res.deleted = inp.orphansToDelete.length;
			res.records = res.records.filter((r) => !inp.orphansToDelete.some((o) => o.uid === r.uid));
		} catch (e) {
			res.errors.push(`Löschen fehlgeschlagen: ${(e as Error).message}`);
		}
		tick("Verwaiste Karten");
	}
	return res;
}

export type { TextCard, IoCard };
