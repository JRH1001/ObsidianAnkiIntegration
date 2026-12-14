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
		el.createEl("h2", { text: `Anki overview · ${this.inp.title}` });
		const status = el.createDiv({ cls: "n2a-muted", text: "Loading data from Anki…" });
		const recs = this.inp.records;
		if (!recs.length) {
			status.setText("No cards from this note have been exported to Anki yet.");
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
				`${recs.length} notes · ${cards.length} cards in Anki — ${tot.new} new, ${tot.learning} learning, ${tot.review} review, ${tot.suspended} suspended` +
					(missing ? ` · ${missing} no longer in Anki` : "")
			);
			el.createDiv({ cls: "n2a-muted", text: `Whole vault: ${this.inp.vaultNoteCount} notes with ${this.inp.vaultCardCount} exported cards.` });

			const list = el.createDiv("n2a-list");
			for (const { r, exists, cs } of rows) {
				const row = list.createDiv({ cls: "n2a-row" + (exists ? "" : " is-recreate") });
				const top = row.createDiv("n2a-row-top");
				top.createSpan({ cls: "n2a-badge " + (r.kind === "io" ? "is-io" : r.kind === "table" ? "is-table" : "is-new"), text: r.kind === "io" ? "Image" : r.kind === "table" ? "Table" : "Text" });
				const t = top.createDiv("n2a-row-title");
				t.createDiv({ cls: "n2a-row-name", text: r.title });
				t.createDiv({
					cls: "n2a-row-ctx",
					text: exists
						? `${r.deck} · ${cs.length} ${cs.length === 1 ? "card" : "cards"}` +
							(cs.length ? ` · ${cs.reduce((a, c) => a + c.reps, 0)} reviews, ${cs.reduce((a, c) => a + c.lapses, 0)} lapses` : "")
						: "Deleted in Anki – will be recreated on the next export",
				});
				if (exists) {
					top.createEl("button", { text: "Open in Anki" }).addEventListener("click", () => {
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
