import { App, Modal } from "obsidian";
import type { Card, IoCard, SyncRecord } from "../types";
import type { PlanRow, Status } from "../sync/plan";
import type { ExecRow } from "../sync/execute";
import { renderAnkiHtml } from "./preview";
import { SEP } from "../cards/build";
import { cardCount } from "../anki/io";
import { buildPreviewCss, type DesignId } from "../anki/design";
import { DeckPicker } from "./deckPicker";
import { normalizeDeckPath } from "./deckTree";

export interface ReviewInput {
	noteTitle: string;
	rows: PlanRow[];
	orphans: SyncRecord[];
	issues: string[];
	decks: string[];
	defaultDeck: string;
	recentDecks: string[];
	design: DesignId;
	/** Anki media file name -> vault path (for previews). */
	mediaPaths: Map<string, string>;
	/** Re-open the occlusion editor for one IO card; returns the rebuilt card or null. */
	editIo(card: IoCard): Promise<IoCard | null>;
}

export interface ReviewOutput {
	rows: ExecRow[];
	deck: string;
	deleteOrphans: SyncRecord[];
}

interface Row {
	plan: PlanRow;
	enabled: boolean;
	open: boolean;
	editing: boolean;
	override: { front?: string; back?: string };
}

export function runReview(app: App, input: ReviewInput): Promise<ReviewOutput | null> {
	return new Promise((resolve) => new ReviewModal(app, input, resolve).open());
}

/** Preview: shows every cloze as its (highlighted) answer. */
export function clozePreview(html: string): string {
	return html.replace(/\{\{c\d+::([\s\S]*?)\}\}/g, '<span class="cloze">$1</span>');
}

const LABEL: Record<Status, string> = {
	new: "Neu",
	changed: "Geändert",
	unchanged: "Unverändert",
	recreate: "In Anki gelöscht",
};

class ReviewModal extends Modal {
	private rows: Row[];
	private page: "list" | "deck" = "list";
	private deck: string | null;
	private deleteOrphans = false;
	private finished = false;

	constructor(
		app: App,
		private input: ReviewInput,
		private done: (r: ReviewOutput | null) => void
	) {
		super(app);
		this.rows = input.rows.map((p) => ({ plan: p, enabled: p.enabled, open: false, editing: false, override: {} }));
		this.deck = input.defaultDeck || input.recentDecks[0] || null;
	}

	onOpen() {
		this.modalEl.addClass("n2a-modal", "n2a-review-modal");
		this.render();
	}
	onClose() {
		this.contentEl.empty();
		if (!this.finished) this.done(null);
	}

	private render() {
		this.contentEl.empty();
		this.contentEl.createEl("style", { text: buildPreviewCss(this.input.design) });
		if (this.page === "list") this.renderList();
		else this.renderDeck();
	}

	private imgSrc = (file: string): string | null => {
		const vp = this.input.mediaPaths.get(file);
		const f = vp ? this.app.vault.getAbstractFileByPath(vp) : null;
		return f && "extension" in f ? this.app.vault.getResourcePath(f as never) : null;
	};

	// ------------------------------------------------------------ page 1
	private renderList() {
		const el = this.contentEl;
		const head = el.createDiv("n2a-head");
		head.createEl("h2", { text: `Karten prüfen · ${this.input.noteTitle}` });
		const counts: Partial<Record<Status, number>> = {};
		for (const r of this.rows) counts[r.plan.status] = (counts[r.plan.status] ?? 0) + 1;
		head.createDiv({
			cls: "n2a-muted",
			text: (Object.keys(LABEL) as Status[])
				.filter((s) => counts[s])
				.map((s) => `${counts[s]} ${LABEL[s].toLowerCase()}`)
				.join(" · "),
		});

		if (this.input.issues.length || this.rows.some((r) => r.plan.card.warnings.length)) {
			const det = el.createEl("details", { cls: "n2a-warnings" });
			const all = [...this.input.issues, ...this.rows.flatMap((r) => r.plan.card.warnings.map((w) => `„${r.plan.card.title}“: ${w}`))];
			det.createEl("summary", { text: `⚠ ${all.length} Hinweis${all.length === 1 ? "" : "e"}` });
			const ul = det.createEl("ul");
			for (const w of all) ul.createEl("li", { text: w });
		}

		const bar = el.createDiv("n2a-toolbar");
		const mk = (label: string, fn: () => void) => bar.createEl("button", { text: label }).addEventListener("click", fn);
		mk("Alle", () => this.setAll(() => true));
		mk("Keine", () => this.setAll(() => false));
		mk("Nur neue & geänderte", () => this.setAll((r) => r.plan.status !== "unchanged" && r.plan.card.defaultEnabled));

		const list = el.createDiv("n2a-list");
		for (const r of this.rows) this.renderRow(list, r);
		if (!this.rows.length) list.createDiv({ cls: "n2a-muted", text: "Keine Karten in dieser Notiz." });

		const foot = el.createDiv("n2a-footer");
		const sel = this.rows.filter((r) => r.enabled).length;
		const io = this.rows.filter((r) => r.enabled && r.plan.card.kind === "io").length;
		foot.createDiv({ cls: "n2a-muted", text: `${sel} ausgewählt${io ? ` (davon ${io} Bildverdeckung)` : ""}${this.input.orphans.length ? ` · ${this.input.orphans.length} nur noch in Anki` : ""}` });
		foot.createDiv("n2a-spacer");
		foot.createEl("button", { text: "Abbrechen" }).addEventListener("click", () => this.close());
		const next = foot.createEl("button", { cls: "mod-cta", text: "Weiter: Deck wählen" });
		next.disabled = sel === 0 && !this.input.orphans.length;
		next.addEventListener("click", () => {
			this.page = "deck";
			this.render();
		});
	}

	private setAll(f: (r: Row) => boolean) {
		this.rows.forEach((r) => (r.enabled = f(r)));
		this.render();
	}

	private renderRow(list: HTMLElement, r: Row) {
		const c = r.plan.card;
		const st = r.plan.status;
		const row = list.createDiv({ cls: `n2a-row is-${st}${r.enabled ? "" : " is-off"}` });
		const top = row.createDiv("n2a-row-top");
		const cb = top.createEl("input", { type: "checkbox" });
		cb.checked = r.enabled;
		cb.addEventListener("change", () => {
			r.enabled = cb.checked;
			row.toggleClass("is-off", !r.enabled);
			this.renderFooterOnly();
		});
		top.createSpan({ cls: `n2a-badge is-${st}`, text: r.plan.renamedFrom ? "Umbenannt" : LABEL[st] });
		if (c.kind === "text" && c.overview) top.createSpan({ cls: "n2a-badge", text: "Übersicht" });
		if (c.kind === "io") top.createSpan({ cls: "n2a-badge is-io", text: `Bild · ${cardCount(c.rects)}` });
		if (c.kind === "table") top.createSpan({ cls: "n2a-badge is-table", text: `Tabelle · ${c.clozeCount}` });
		const title = top.createDiv("n2a-row-title");
		if (c.context.length) title.createDiv({ cls: "n2a-row-ctx", text: c.context.join(SEP) });
		title.createDiv({ cls: "n2a-row-name", text: c.title || "(ohne Titel)" });
		if (c.warnings.length) top.createSpan({ cls: "n2a-warn-dot", text: "⚠", attr: { "aria-label": c.warnings.join("\n") } });
		const chev = top.createEl("button", { cls: "clickable-icon n2a-chev", text: r.open ? "▾" : "▸", attr: { "aria-label": "Vorschau" } });
		chev.addEventListener("click", () => {
			r.open = !r.open;
			this.render();
		});
		title.addEventListener("click", () => {
			r.open = !r.open;
			this.render();
		});
		if (r.open) this.renderPreview(row, r);
	}

	private renderFooterOnly() {
		const sel = this.rows.filter((r) => r.enabled).length;
		const io = this.rows.filter((r) => r.enabled && r.plan.card.kind === "io").length;
		const txt = this.contentEl.querySelector(".n2a-footer .n2a-muted");
		if (txt) txt.setText(`${sel} ausgewählt${io ? ` (davon ${io} Bildverdeckung)` : ""}${this.input.orphans.length ? ` · ${this.input.orphans.length} nur noch in Anki` : ""}`);
		const btn = this.contentEl.querySelector<HTMLButtonElement>(".n2a-footer .mod-cta");
		if (btn) btn.disabled = sel === 0 && !this.input.orphans.length;
	}

	private renderPreview(row: HTMLElement, r: Row) {
		const c = r.plan.card;
		const box = row.createDiv("n2a-preview");
		const front = box.createDiv("n2a-side");
		const back = box.createDiv("n2a-side");
		front.createDiv({ cls: "n2a-side-label", text: c.kind === "io" ? "Kopfzeile" : "Vorderseite" });
		back.createDiv({ cls: "n2a-side-label", text: c.kind === "io" ? "Bild & Masken" : c.kind === "table" ? "Tabelle (alle Lücken aufgedeckt)" : "Rückseite" });
		const design = c.kind === "io" ? "" : " n2a-anki-preview";
		const fBody = front.createDiv("n2a-card-body" + design);
		const bBody = back.createDiv("n2a-card-body" + design);

		const draw = () => {
			if (c.kind === "text") {
				renderAnkiHtml(fBody, r.override.front ?? c.frontHtml, this.imgSrc);
				renderAnkiHtml(bBody, `<div class="card-body">${r.override.back ?? c.backHtml}</div>`, this.imgSrc);
			} else if (c.kind === "table") {
				renderAnkiHtml(fBody, r.override.front ?? c.headerHtml, this.imgSrc);
				renderAnkiHtml(bBody, `<div class="card-body">${clozePreview(r.override.back ?? c.textHtml)}</div>`, this.imgSrc);
			} else {
				renderAnkiHtml(fBody, r.override.front ?? c.headerHtml, this.imgSrc);
				bBody.empty();
				const wrap = bBody.createDiv("n2a-io-thumb");
				const src = this.imgSrc(c.imageFile);
				if (src) wrap.createEl("img", { attr: { src } });
				const ov = wrap.createDiv("n2a-io-overlay");
				for (const rc of c.rects) {
					const d = ov.createDiv("n2a-rect");
					d.setCssStyles({ left: `${rc.x * 100}%`, top: `${rc.y * 100}%`, width: `${rc.w * 100}%`, height: `${rc.h * 100}%` });
					d.createSpan({ cls: "n2a-rect-label", text: String(rc.group) });
				}
			}
		};
		draw();

		const actions = box.createDiv("n2a-preview-actions");
		if (c.kind === "io") {
			actions.createEl("button", { text: "Masken bearbeiten" }).addEventListener("click", async () => {
				const rebuilt = await this.input.editIo(c);
				if (rebuilt) {
					r.plan.card = rebuilt;
					const rec = r.plan.record;
					if (rec && r.plan.status !== "recreate") r.plan.status = rec.srcHash === rebuilt.srcHash ? "unchanged" : "changed";
					r.enabled = r.plan.status !== "unchanged";
				}
				this.render();
			});
			return;
		}
		const edit = actions.createEl("button", { text: r.editing ? "Bearbeiten schließen" : "Bearbeiten" });
		edit.addEventListener("click", () => {
			r.editing = !r.editing;
			this.render();
		});
		if (!r.editing) return;
		const ed = box.createDiv("n2a-edit");
		ed.createDiv({ cls: "n2a-muted", text: "HTML-Felder. Gilt nur für diesen Export – dauerhafte Änderungen gehören in die Notiz." });
		const mkArea = (label: string, value: string, set: (v: string) => void) => {
			ed.createDiv({ cls: "n2a-side-label", text: label });
			const ta = ed.createEl("textarea", { attr: { rows: "4", spellcheck: "false" } });
			ta.value = value;
			ta.addEventListener("input", () => {
				set(ta.value);
				draw();
			});
		};
		if (c.kind === "table") {
			mkArea("Kopfzeile (HTML)", r.override.front ?? c.headerHtml, (v) => (r.override.front = v));
			mkArea("Tabelle mit Lücken {{c1::…}} (HTML)", r.override.back ?? c.textHtml, (v) => (r.override.back = v));
		} else {
			mkArea("Vorderseite (HTML)", r.override.front ?? c.frontHtml, (v) => (r.override.front = v));
			mkArea("Rückseite (HTML)", r.override.back ?? c.backHtml, (v) => (r.override.back = v));
		}
	}

	// ------------------------------------------------------------ page 2
	private renderDeck() {
		const el = this.contentEl;
		el.createEl("h2", { text: "Ziel-Deck wählen" });
		const body = el.createDiv("n2a-deck");

		const picker = new DeckPicker(body, {
			decks: this.input.decks,
			recent: this.input.recentDecks,
			initial: this.deck,
			onChange: (p) => {
				this.deck = p ? normalizeDeckPath(p) : null;
				sync();
			},
			onConfirm: () => {
				if (this.deck) go.click();
			},
		});
		body.createDiv({ cls: "n2a-muted", text: "Neue Karten landen in diesem Deck. Bereits vorhandene Karten bleiben in ihrem Deck und werden nur aktualisiert." });

		const sendable = this.rows.filter((r) => r.enabled);
		const n = (s: Status[]) => sendable.filter((r) => s.includes(r.plan.status)).length;
		body.createEl("h4", { text: "Zusammenfassung" });
		body.createEl("ul").append(
			...[
				`${n(["new", "recreate"])} Karten werden neu angelegt`,
				`${n(["changed"])} Karten werden aktualisiert`,
			].map((t) => createEl("li", { text: t }))
		);

		if (this.input.orphans.length) {
			const lab = body.createEl("label", { cls: "n2a-check" });
			const cb = lab.createEl("input", { type: "checkbox" });
			cb.checked = this.deleteOrphans;
			cb.addEventListener("change", () => (this.deleteOrphans = cb.checked));
			lab.createSpan({ text: ` ${this.input.orphans.length} Karten, die in der Notiz nicht mehr vorkommen, in Anki löschen` });
			const det = body.createEl("details");
			det.createEl("summary", { text: "Welche?" });
			const ul = det.createEl("ul");
			for (const o of this.input.orphans) ul.createEl("li", { text: o.title });
		}

		const foot = el.createDiv("n2a-footer");
		foot.createDiv("n2a-spacer");
		foot.createEl("button", { text: "Zurück" }).addEventListener("click", () => {
			this.page = "list";
			this.render();
		});
		const go = foot.createEl("button", { cls: "mod-cta", text: "Zu Anki hinzufügen" });
		const sync = () => (go.disabled = !this.chosenDeck());
		sync();
		picker.focus();
		go.addEventListener("click", () => {
			const deck = this.chosenDeck();
			if (!deck) return;
			this.finished = true;
			this.done({
				deck,
				deleteOrphans: this.deleteOrphans ? this.input.orphans : [],
				rows: this.rows
					.filter((r) => r.enabled && r.plan.status !== "unchanged")
					.map((r) => ({
						card: r.plan.card as Card,
						status: r.plan.status as Exclude<Status, "unchanged">,
						record: r.plan.record,
						override: r.override.front !== undefined || r.override.back !== undefined ? r.override : undefined,
					})),
			});
			this.close();
		});
	}

	private chosenDeck(): string | null {
		return this.deck ? normalizeDeckPath(this.deck) || null : null;
	}
}
