import { App, Modal, Notice, TFile } from "obsidian";
import type { Rect } from "../types";
import { cardCount } from "../anki/io";

export interface IoItem {
	key: string;
	file: TFile;
	title: string;
	context: string[];
	prefill?: { rects: Rect[]; hideAll: boolean };
}

export type IoDecision = { action: "add"; rects: Rect[]; hideAll: boolean } | { action: "skip" };

interface W extends Rect {
	id: number;
}
interface Work {
	rects: W[];
	hideAll: boolean;
	undo: W[][];
}
type Drag =
	| { kind: "draw"; x0: number; y0: number }
	| { kind: "move"; id: number; start: W; x0: number; y0: number }
	| { kind: "resize"; id: number; handle: string; start: W; undone: boolean };

const MIN = 0.004;
const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** Opens the editor for a queue of images. Resolves with one decision per image, or null if cancelled. */
export function runIoEditor(app: App, items: IoItem[], defaultHideAll: boolean): Promise<Map<string, IoDecision> | null> {
	return new Promise((resolve) => new IoEditorModal(app, items, defaultHideAll, resolve).open());
}

class IoEditorModal extends Modal {
	private idx = 0;
	private work = new Map<string, Work>();
	private decisions = new Map<string, IoDecision>();
	private selected: number | null = null;
	private nextId = 1;
	private drag: Drag | null = null;
	private ghost: HTMLElement | null = null;
	private finished = false;

	private overlay!: HTMLElement;
	private listEl!: HTMLElement;
	private infoEl!: HTMLElement;
	private addBtn!: HTMLButtonElement;

	constructor(
		app: App,
		private items: IoItem[],
		private defaultHideAll: boolean,
		private done: (r: Map<string, IoDecision> | null) => void
	) {
		super(app);
	}

	private get item(): IoItem {
		return this.items[this.idx];
	}
	private get w(): Work {
		let w = this.work.get(this.item.key);
		if (!w) {
			const pre = this.item.prefill;
			w = {
				rects: (pre?.rects ?? []).map((r) => ({ ...r, id: this.nextId++ })),
				hideAll: pre?.hideAll ?? this.defaultHideAll,
				undo: [],
			};
			this.work.set(this.item.key, w);
		}
		return w;
	}

	onOpen() {
		this.modalEl.addClass("n2a-modal", "n2a-io-modal");
		this.scope.register(["Mod"], "Enter", () => {
			this.commit("add");
			return false;
		});
		this.scope.register(["Mod"], "z", () => {
			this.undo();
			return false;
		});
		const del = (evt: KeyboardEvent) => {
			if (evt.target instanceof HTMLInputElement || evt.target instanceof HTMLTextAreaElement) return true;
			this.removeSelected();
			return false;
		};
		this.scope.register([], "Delete", del);
		this.scope.register([], "Backspace", del);
		this.render();
	}

	onClose() {
		this.contentEl.empty();
		if (!this.finished) this.done(null);
	}

	// ------------------------------------------------------------ layout
	private render() {
		const { contentEl } = this;
		contentEl.empty();
		this.selected = null;
		const it = this.item;

		const head = contentEl.createDiv("n2a-io-head");
		head.createEl("h2", { text: `Bildverdeckung · Bild ${this.idx + 1} von ${this.items.length}` });
		head.createDiv({ cls: "n2a-io-path", text: [...it.context, it.title].join(" › ") });

		const body = contentEl.createDiv("n2a-io-body");
		const stage = body.createDiv("n2a-io-stage");
		const wrap = stage.createDiv("n2a-io-canvas");
		const img = wrap.createEl("img", { attr: { src: this.app.vault.getResourcePath(it.file), draggable: "false" } });
		img.addEventListener("error", () => new Notice(`Bild konnte nicht geladen werden: ${it.file.path}`));
		this.overlay = wrap.createDiv("n2a-io-overlay");
		wrap.addEventListener("pointerdown", (e) => this.onDown(e, wrap));
		wrap.addEventListener("pointermove", (e) => this.onMove(e));
		wrap.addEventListener("pointerup", (e) => this.onUp(e, wrap));
		wrap.addEventListener("pointercancel", (e) => this.onUp(e, wrap));

		const side = body.createDiv("n2a-io-side");
		side.createEl("h4", { text: "Modus" });
		const modes: [boolean, string, string][] = [
			[true, "Alle verdecken, eine raten", "Beim Lernen sind alle Masken sichtbar, nur die aktuelle wird abgefragt."],
			[false, "Eine verdecken, eine raten", "Nur die abgefragte Maske ist verdeckt."],
		];
		for (const [val, label, hint] of modes) {
			const row = side.createEl("label", { cls: "n2a-io-mode" });
			const r = row.createEl("input", { type: "radio", attr: { name: "n2a-mode" } });
			r.checked = this.w.hideAll === val;
			r.addEventListener("change", () => (this.w.hideAll = val));
			const t = row.createDiv();
			t.createDiv({ text: label });
			t.createDiv({ cls: "n2a-muted", text: hint });
		}
		side.createEl("h4", { text: "Masken" });
		this.infoEl = side.createDiv("n2a-muted");
		this.listEl = side.createDiv("n2a-io-list");
		side.createDiv({
			cls: "n2a-muted n2a-io-help",
			text: "Rechteck aufziehen · Maske anklicken zum Verschieben/Skalieren · Entf löscht · Strg/Cmd+Z macht rückgängig · gleiche Nummer = eine gemeinsame Karte",
		});

		const foot = contentEl.createDiv("n2a-footer");
		foot.createEl("button", { text: "Abbrechen" }).addEventListener("click", () => this.close());
		foot.createDiv("n2a-spacer");
		const back = foot.createEl("button", { text: "Zurück" });
		back.disabled = this.idx === 0;
		back.addEventListener("click", () => {
			this.idx--;
			this.render();
		});
		foot.createEl("button", { text: "Überspringen" }).addEventListener("click", () => this.commit("skip"));
		this.addBtn = foot.createEl("button", { cls: "mod-cta" });
		this.addBtn.addEventListener("click", () => this.commit("add"));
		this.refresh();
	}

	private refresh() {
		this.refreshOverlay();
		this.refreshList();
		const n = cardCount(this.w.rects);
		this.infoEl.setText(this.w.rects.length ? `${this.w.rects.length} Masken → ${n} ${n === 1 ? "Karte" : "Karten"}` : "Noch keine Maske gezeichnet.");
		const last = this.idx === this.items.length - 1;
		this.addBtn.setText(last ? "Hinzufügen & fertig" : "Hinzufügen & weiter");
		this.addBtn.disabled = this.w.rects.length === 0;
	}

	private refreshOverlay() {
		this.overlay.empty();
		for (const r of this.w.rects) {
			const el = this.overlay.createDiv({ cls: "n2a-rect" + (r.id === this.selected ? " is-selected" : "") });
			el.dataset.id = String(r.id);
			el.setCssStyles({ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` });
			el.createSpan({ cls: "n2a-rect-label", text: String(r.group) });
			if (r.id === this.selected) {
				for (const h of ["nw", "ne", "sw", "se"]) {
					const hd = el.createDiv({ cls: `n2a-handle n2a-handle-${h}` });
					hd.dataset.handle = h;
				}
			}
		}
	}

	private refreshList() {
		this.listEl.empty();
		this.w.rects.forEach((r, i) => {
			const row = this.listEl.createDiv({ cls: "n2a-io-item" + (r.id === this.selected ? " is-selected" : "") });
			row.createSpan({ text: `Maske ${i + 1}` });
			row.createSpan({ cls: "n2a-muted", text: "Karte" });
			const num = row.createEl("input", { type: "number", attr: { min: "1", step: "1" } });
			num.value = String(r.group);
			num.addEventListener("change", () => {
				const v = Math.max(1, Math.floor(Number(num.value) || 1));
				this.snapshot();
				r.group = v;
				this.refresh();
			});
			const del = row.createEl("button", { cls: "clickable-icon", attr: { "aria-label": "Maske löschen" }, text: "×" });
			del.addEventListener("click", () => {
				this.snapshot();
				this.w.rects = this.w.rects.filter((x) => x.id !== r.id);
				this.refresh();
			});
			row.addEventListener("click", (e) => {
				if (e.target === row) {
					this.selected = r.id;
					this.refresh();
				}
			});
		});
	}

	// -------------------------------------------------------- interaction
	private pt(e: PointerEvent): { x: number; y: number } {
		const b = this.overlay.getBoundingClientRect();
		return { x: clamp((e.clientX - b.left) / b.width), y: clamp((e.clientY - b.top) / b.height) };
	}
	private snapshot() {
		this.w.undo.push(this.w.rects.map((r) => ({ ...r })));
		if (this.w.undo.length > 100) this.w.undo.shift();
	}
	private undo() {
		const prev = this.w.undo.pop();
		if (!prev) return;
		this.w.rects = prev;
		this.selected = null;
		this.refresh();
	}
	private removeSelected() {
		if (this.selected === null) return;
		this.snapshot();
		this.w.rects = this.w.rects.filter((r) => r.id !== this.selected);
		this.selected = null;
		this.refresh();
	}
	private nextGroup(): number {
		return this.w.rects.reduce((m, r) => Math.max(m, r.group), 0) + 1;
	}

	private onDown(e: PointerEvent, wrap: HTMLElement) {
		if (e.button !== 0) return;
		const t = e.target as HTMLElement;
		const rectEl = t.closest<HTMLElement>("[data-id]");
		const handle = t.dataset.handle;
		const p = this.pt(e);
		wrap.setPointerCapture(e.pointerId);
		if (rectEl) {
			const id = Number(rectEl.dataset.id);
			const r = this.w.rects.find((x) => x.id === id);
			if (!r) return;
			this.selected = id;
			this.drag = handle
				? { kind: "resize", id, handle, start: { ...r }, undone: false }
				: { kind: "move", id, start: { ...r }, x0: p.x, y0: p.y };
			this.snapshot();
			this.refresh();
			return;
		}
		this.selected = null;
		this.drag = { kind: "draw", x0: p.x, y0: p.y };
		this.ghost = this.overlay.createDiv("n2a-rect is-ghost");
		this.refreshList();
	}

	private onMove(e: PointerEvent) {
		const d = this.drag;
		if (!d) return;
		const p = this.pt(e);
		if (d.kind === "draw") {
			const x = Math.min(d.x0, p.x), y = Math.min(d.y0, p.y);
			this.ghost?.setCssStyles({ left: `${x * 100}%`, top: `${y * 100}%`, width: `${Math.abs(p.x - d.x0) * 100}%`, height: `${Math.abs(p.y - d.y0) * 100}%` });
			return;
		}
		const r = this.w.rects.find((x) => x.id === d.id);
		if (!r) return;
		if (d.kind === "move") {
			r.x = clamp(d.start.x + p.x - d.x0);
			r.y = clamp(d.start.y + p.y - d.y0);
			r.x = Math.min(r.x, 1 - r.w);
			r.y = Math.min(r.y, 1 - r.h);
		} else {
			const s = d.start;
			let x1 = s.x, y1 = s.y, x2 = s.x + s.w, y2 = s.y + s.h;
			if (d.handle.includes("w")) x1 = p.x; else x2 = p.x;
			if (d.handle.includes("n")) y1 = p.y; else y2 = p.y;
			r.x = Math.min(x1, x2);
			r.y = Math.min(y1, y2);
			r.w = Math.abs(x2 - x1);
			r.h = Math.abs(y2 - y1);
		}
		this.refreshOverlay();
	}

	private onUp(e: PointerEvent, wrap: HTMLElement) {
		const d = this.drag;
		this.drag = null;
		if (wrap.hasPointerCapture(e.pointerId)) wrap.releasePointerCapture(e.pointerId);
		if (!d) return;
		if (d.kind === "draw") {
			this.ghost?.remove();
			this.ghost = null;
			const p = this.pt(e);
			const w = Math.abs(p.x - d.x0), h = Math.abs(p.y - d.y0);
			if (w >= MIN && h >= MIN) {
				this.snapshot();
				const r: W = { id: this.nextId++, x: Math.min(d.x0, p.x), y: Math.min(d.y0, p.y), w, h, group: this.nextGroup() };
				this.w.rects.push(r);
				this.selected = r.id;
			}
		} else {
			const r = this.w.rects.find((x) => x.id === d.id);
			if (r && (r.w < MIN || r.h < MIN)) this.w.rects = this.w.rects.filter((x) => x.id !== d.id);
			if (r && JSON.stringify(r) === JSON.stringify(d.start)) this.w.undo.pop(); // no-op click: drop snapshot
		}
		this.refresh();
	}

	// ------------------------------------------------------------ results
	private commit(action: "add" | "skip") {
		const w = this.w;
		if (action === "add") {
			if (!w.rects.length) return;
			this.decisions.set(this.item.key, {
				action: "add",
				hideAll: w.hideAll,
				rects: w.rects.map(({ id: _id, ...r }) => r),
			});
		} else {
			this.decisions.set(this.item.key, { action: "skip" });
		}
		if (this.idx < this.items.length - 1) {
			this.idx++;
			this.render();
		} else {
			this.finished = true;
			this.done(this.decisions);
			this.close();
		}
	}
}
