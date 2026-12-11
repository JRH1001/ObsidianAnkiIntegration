import { App, Modal, Notice } from "obsidian";
import type { AnkiClient, CardInfo } from "../anki/client";
import type { SyncRecord } from "../types";

export interface OverviewInput {
	title: string;
	records: SyncRecord[];
	vaultNoteCount: number;
	vaultCardCount: number;
	anki: AnkiClient;
}

const STATE = (c: CardInfo): "suspended" | "new" | "learning" | "review" => {
	if (c.queue === -1) return "suspended";
	if (c.queue === 0) return "new";
	if (c.queue === 1 || c.queue === 3 && c.type === 1) return "learning";
	return "review";
};

export class OverviewModal extends Modal {
	constructor(app: App, private inp: OverviewInput) {
		super(app);
	}

	async onOpen() {
		this.modalEl.addClass("n2a-modal", "n2a-overview-modal");
		const el = this.contentEl;
		el.createEl("h2", { text: `Anki-Übersicht · ${this.inp.title}` });
		const status = el.createDiv({ cls: "n2a-muted", text: "Lade Daten aus Anki…" });
		const recs = this.inp.records;
		if (!recs.length) {
			status.setText("Aus dieser Notiz wurden noch keine Karten nach Anki exportiert.");
			return;
		}
		try {
			const infos = await this.inp.anki.notesInfo(recs.map((r) => r.ankiNoteId));
			const cardIds = infos.flatMap((i) => i.cards ?? []);
			const cards = cardIds.length ? await this.inp.anki.cardsInfo(cardIds) : [];
			const byNote = new Map<number, CardInfo[]>();
			for (const c of cards) byNote.set(c.note, [...(byNote.get(c.note) ?? []), c]);

			const tot = { new: 0, learning: 0, review: 0, suspended: 0 };
			let missing = 0;
			const rows = recs.map((r, i) => {
				const exists = typeof infos[i]?.noteId === "number";
				const cs = byNote.get(r.ankiNoteId) ?? [];
				if (!exists) missing++;
				for (const c of cs) tot[STATE(c)]++;
				return { r, exists, cs };
			});
			status.setText(
				`${recs.length} Notizen · ${cards.length} Karten in Anki — ${tot.new} neu, ${tot.learning} lernend, ${tot.review} fällig/gelernt, ${tot.suspended} pausiert` +
					(missing ? ` · ${missing} in Anki nicht mehr vorhanden` : "")
			);
			el.createDiv({ cls: "n2a-muted", text: `Gesamter Vault: ${this.inp.vaultNoteCount} Notizen mit ${this.inp.vaultCardCount} exportierten Karten.` });

			const list = el.createDiv("n2a-list");
			for (const { r, exists, cs } of rows) {
				const row = list.createDiv({ cls: "n2a-row" + (exists ? "" : " is-recreate") });
				const top = row.createDiv("n2a-row-top");
				top.createSpan({ cls: "n2a-badge " + (r.kind === "io" ? "is-io" : r.kind === "table" ? "is-table" : "is-new"), text: r.kind === "io" ? "Bild" : r.kind === "table" ? "Tabelle" : "Text" });
				const t = top.createDiv("n2a-row-title");
				t.createDiv({ cls: "n2a-row-name", text: r.title });
				t.createDiv({
					cls: "n2a-row-ctx",
					text: exists
						? `${r.deck} · ${cs.length} ${cs.length === 1 ? "Karte" : "Karten"}` +
							(cs.length ? ` · ${cs.reduce((a, c) => a + c.reps, 0)} Wiederholungen, ${cs.reduce((a, c) => a + c.lapses, 0)} Fehler` : "")
						: "In Anki gelöscht – wird beim nächsten Export neu angelegt",
				});
				if (exists) {
					top.createEl("button", { text: "In Anki öffnen" }).addEventListener("click", () => {
						this.inp.anki.guiBrowse(`nid:${r.ankiNoteId}`).catch((e: Error) => new Notice(e.message));
					});
				}
			}
		} catch (e) {
			status.setText((e as Error).message);
		}
	}

	onClose() {
		this.contentEl.empty();
	}
}
