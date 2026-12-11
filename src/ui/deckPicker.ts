import { setIcon } from "obsidian";
import {
	allBranchPaths, ancestorsOf, buildTree, creationOptions, DECK_SEP, findExisting, leafOf,
	searchDecks, visibleRows, type CreateOption, type DeckNode, type SearchHit,
} from "./deckTree";

export interface DeckPickerOptions {
	decks: string[];
	recent: string[];
	initial: string | null;
	onChange(path: string | null): void;
	/** Enter / double click on the chosen deck. */
	onConfirm(): void;
}

type Row =
	| { t: "deck"; path: string; depth: number; node?: DeckNode; hit?: SearchHit }
	| { t: "create"; opt: CreateOption };

/** Searchable, collapsible deck tree with recents, breadcrumb target and inline deck creation. */
export class DeckPicker {
	private roots: DeckNode[];
	private names: string[];
	private expanded = new Set<string>();
	private selected: string | null;
	/** Last chosen EXISTING deck: the parent offered for "new sub-deck" (stays stable while a new deck is selected). */
	private anchor: string | null = null;
	private query = "";
	private rows: Row[] = [];

	private input!: HTMLInputElement;
	private recentEl!: HTMLElement;
	private listEl!: HTMLElement;
	private targetEl!: HTMLElement;

	constructor(parent: HTMLElement, private o: DeckPickerOptions) {
		this.names = [...o.decks];
		this.roots = buildTree(this.names);
		this.selected = o.initial ? findExisting(this.names, o.initial) ?? o.initial : null;
		this.anchor = this.selected && findExisting(this.names, this.selected) ? this.selected : null;
		if (this.selected) this.reveal(this.selected);
		else this.roots.slice(0, 1).forEach((r) => this.expanded.add(r.path));
		this.build(parent);
		this.render();
	}

	value(): string | null {
		return this.selected;
	}
	focus() {
		this.input.focus();
	}

	// ------------------------------------------------------------------ DOM
	private build(parent: HTMLElement) {
		const root = parent.createDiv("n2a-dp");
		const bar = root.createDiv("n2a-dp-search");
		setIcon(bar.createSpan("n2a-dp-search-icon"), "search");
		this.input = bar.createEl("input", { type: "text", attr: { placeholder: "Deck suchen – oder neuen Namen eingeben …", spellcheck: "false", "aria-label": "Deck suchen" } });
		const clear = bar.createEl("button", { cls: "clickable-icon n2a-dp-clear is-hidden", attr: { "aria-label": "Suche leeren" } });
		setIcon(clear, "x");
		clear.addEventListener("click", () => {
			this.setQuery("");
			this.input.focus();
		});
		this.input.addEventListener("input", () => {
			this.query = this.input.value;
			clear.toggleClass("is-hidden", !this.query);
			this.render();
		});
		this.input.addEventListener("keydown", (e) => this.onKey(e));

		const meta = root.createDiv("n2a-dp-meta");
		this.recentEl = meta.createDiv("n2a-dp-recent");
		const tools = meta.createDiv("n2a-dp-tools");
		const mk = (icon: string, label: string, fn: () => void) => {
			const b = tools.createEl("button", { cls: "clickable-icon", attr: { "aria-label": label } });
			setIcon(b, icon);
			b.addEventListener("click", fn);
		};
		mk("chevrons-down", "Alle aufklappen", () => {
			allBranchPaths(this.roots).forEach((p) => this.expanded.add(p));
			this.setQuery("");
		});
		mk("chevrons-up", "Alle zuklappen", () => {
			this.expanded.clear();
			if (this.selected) this.reveal(this.selected);
			this.setQuery("");
		});

		this.listEl = root.createDiv({ cls: "n2a-dp-list", attr: { role: "listbox" } });
		root.createDiv({ cls: "n2a-muted n2a-dp-hint", text: "Tippen zum Filtern · ↑↓ wählen · ←→ ein-/ausklappen · Enter bestätigt · „::“ legt Unterdecks an" });
		this.targetEl = root.createDiv("n2a-dp-target");
	}

	private setQuery(q: string) {
		this.query = q;
		this.input.value = q;
		this.input.parentElement?.querySelector(".n2a-dp-clear")?.toggleClass("is-hidden", !q);
		this.render();
	}

	private reveal(path: string) {
		ancestorsOf(path).forEach((a) => this.expanded.add(a));
	}

	private select(path: string | null, scroll = true) {
		this.selected = path;
		if (path && findExisting(this.names, path)) this.anchor = path;
		this.o.onChange(path);
		this.render(scroll);
	}

	// --------------------------------------------------------------- render
	private buildRows(): Row[] {
		if (!this.query.trim()) {
			return visibleRows(this.roots, this.expanded).map((r) => ({ t: "deck", path: r.node.path, depth: r.depth, node: r.node }));
		}
		const hits = searchDecks(this.names, this.query);
		const rows: Row[] = hits.map((h) => ({ t: "deck", path: h.path, depth: 0, hit: h }));
		for (const opt of creationOptions(this.names, this.query, this.anchor)) rows.push({ t: "create", opt });
		return rows;
	}

	private render(scroll = true) {
		this.rows = this.buildRows();
		this.renderRecent();
		this.renderList();
		this.renderTarget();
		if (scroll) this.listEl.querySelector(".is-selected")?.scrollIntoView({ block: "nearest" });
	}

	private renderRecent() {
		this.recentEl.empty();
		const rec = this.o.recent.map((r) => findExisting(this.names, r)).filter((r): r is string => !!r).slice(0, 5);
		if (!rec.length || this.query.trim()) return;
		this.recentEl.createSpan({ cls: "n2a-muted", text: "Zuletzt:" });
		for (const path of rec) {
			const chip = this.recentEl.createEl("button", { cls: "n2a-dp-chip" + (path === this.selected ? " is-selected" : ""), attr: { "aria-label": path, title: path } });
			chip.setText(leafOf(path));
			chip.addEventListener("click", () => {
				this.reveal(path);
				this.select(path);
			});
		}
	}

	private renderList() {
		this.listEl.empty();
		const searching = !!this.query.trim();
		if (searching && !this.rows.length) {
			this.listEl.createDiv({ cls: "n2a-muted n2a-dp-empty", text: "Kein Deck gefunden." });
			return;
		}
		if (!this.rows.length) {
			this.listEl.createDiv({ cls: "n2a-muted n2a-dp-empty", text: "In Anki gibt es noch kein Deck – tippe oben einen Namen ein, um eines anzulegen." });
			return;
		}
		for (const row of this.rows) {
			if (row.t === "create") this.renderCreate(row.opt);
			else this.renderDeck(row);
		}
		if (searching && this.rows.filter((r) => r.t === "deck").length >= 100) {
			this.listEl.createDiv({ cls: "n2a-muted n2a-dp-empty", text: "Nur die ersten 100 Treffer – Suche weiter eingrenzen." });
		}
	}

	private renderDeck(row: Extract<Row, { t: "deck" }>) {
		const sel = row.path === this.selected;
		const el = this.listEl.createDiv({ cls: "n2a-dp-row" + (sel ? " is-selected" : ""), attr: { role: "option", "aria-selected": String(sel) } });
		el.setCssStyles({ paddingLeft: `calc(var(--size-4-2) + ${row.depth} * 18px)` });

		if (row.node) {
			const node = row.node;
			const toggle = el.createSpan("n2a-dp-toggle");
			if (node.children.length) {
				setIcon(toggle, this.expanded.has(node.path) ? "chevron-down" : "chevron-right");
				toggle.addEventListener("click", (e) => {
					e.stopPropagation();
					this.toggle(node.path);
				});
			}
			el.createSpan({ cls: "n2a-dp-name", text: node.name });
			if (node.count) el.createSpan({ cls: "n2a-dp-count", text: String(node.count), attr: { "aria-label": `${node.count} Unterdecks` } });
		} else if (row.hit) {
			this.renderPath(el.createSpan("n2a-dp-name"), row.path, row.hit.ranges);
		}
		if (sel) setIcon(el.createSpan("n2a-dp-check"), "check");

		el.addEventListener("click", () => {
			if (row.hit) {
				this.reveal(row.path);
				this.setQuery("");
			}
			this.select(row.path);
			this.input.focus();
		});
		el.addEventListener("dblclick", () => this.o.onConfirm());
	}

	private renderCreate(opt: CreateOption) {
		const sel = opt.path === this.selected;
		const el = this.listEl.createDiv({ cls: "n2a-dp-row n2a-dp-create" + (sel ? " is-selected" : ""), attr: { role: "option" } });
		setIcon(el.createSpan("n2a-dp-toggle"), "plus");
		const label = el.createSpan("n2a-dp-name");
		if (opt.parent) {
			label.createSpan({ text: "Neues Unterdeck " });
			label.createEl("strong", { text: leafOf(opt.path) });
			label.createSpan({ cls: "n2a-muted", text: ` in ${opt.parent}` });
		} else {
			label.createSpan({ text: "Neues Deck " });
			label.createEl("strong", { text: opt.path });
		}
		if (sel) setIcon(el.createSpan("n2a-dp-check"), "check");
		el.addEventListener("click", () => {
			this.setQuery("");
			this.select(opt.path);
			this.input.focus();
		});
	}

	/** Ancestors muted, leaf strong, search words highlighted. */
	private renderPath(el: HTMLElement, path: string, ranges: [number, number][]) {
		const parts = path.split(DECK_SEP);
		let offset = 0;
		parts.forEach((part, i) => {
			const seg = el.createSpan({ cls: i === parts.length - 1 ? "n2a-dp-leaf" : "n2a-dp-anc" });
			this.highlight(seg, part, offset, ranges);
			offset += part.length + DECK_SEP.length;
			if (i < parts.length - 1) el.createSpan({ cls: "n2a-dp-sep", text: " › " });
		});
	}

	private highlight(el: HTMLElement, text: string, offset: number, ranges: [number, number][]) {
		let pos = 0;
		for (const [s, e] of ranges) {
			const a = Math.max(s - offset, 0), b = Math.min(e - offset, text.length);
			if (b <= a || a < pos) continue;
			if (a > pos) el.appendText(text.slice(pos, a));
			el.createEl("mark", { text: text.slice(a, b) });
			pos = b;
		}
		if (pos < text.length) el.appendText(text.slice(pos));
	}

	private renderTarget() {
		this.targetEl.empty();
		this.targetEl.createSpan({ cls: "n2a-muted", text: "Ziel" });
		if (!this.selected) {
			this.targetEl.createSpan({ cls: "n2a-muted", text: "noch kein Deck gewählt" });
			return;
		}
		const crumbs = this.targetEl.createDiv("n2a-dp-crumbs");
		this.selected.split(DECK_SEP).forEach((p, i, a) => {
			crumbs.createSpan({ cls: "n2a-dp-crumb", text: p });
			if (i < a.length - 1) crumbs.createSpan({ cls: "n2a-dp-sep", text: "›" });
		});
		if (!findExisting(this.names, this.selected)) this.targetEl.createSpan({ cls: "n2a-badge is-new", text: "wird angelegt" });
	}

	private toggle(path: string) {
		if (this.expanded.has(path)) this.expanded.delete(path);
		else this.expanded.add(path);
		this.render(false);
	}

	// ------------------------------------------------------------- keyboard
	private onKey(e: KeyboardEvent) {
		const deckRows = this.rows;
		const idx = deckRows.findIndex((r) => (r.t === "deck" ? r.path : r.opt.path) === this.selected);
		const pathOf = (r: Row) => (r.t === "deck" ? r.path : r.opt.path);
		switch (e.key) {
			case "ArrowDown":
			case "ArrowUp": {
				e.preventDefault();
				if (!deckRows.length) return;
				const next = e.key === "ArrowDown" ? Math.min(idx + 1, deckRows.length - 1) : Math.max(idx < 0 ? 0 : idx - 1, 0);
				this.select(pathOf(deckRows[idx < 0 ? 0 : next]));
				return;
			}
			case "ArrowRight":
			case "ArrowLeft": {
				if (this.query.trim() || this.selected === null) return;
				const node = this.findNode(this.selected);
				if (!node) return;
				e.preventDefault();
				if (e.key === "ArrowRight") {
					if (node.children.length && !this.expanded.has(node.path)) this.toggle(node.path);
					else if (node.children.length) this.select(node.children[0].path);
				} else if (node.children.length && this.expanded.has(node.path)) this.toggle(node.path);
				else {
					const parents = ancestorsOf(node.path);
					if (parents.length) this.select(parents[parents.length - 1]);
				}
				return;
			}
			case "Enter":
				e.preventDefault();
				if (this.selected) this.o.onConfirm();
				else if (deckRows.length) this.select(pathOf(deckRows[0]));
				return;
			case "Escape":
				if (this.query) {
					e.preventDefault();
					e.stopPropagation();
					this.setQuery("");
				}
				return;
		}
	}

	private findNode(path: string): DeckNode | null {
		let level = this.roots;
		let found: DeckNode | null = null;
		for (const part of path.split(DECK_SEP)) {
			found = level.find((n) => n.name === part) ?? null;
			if (!found) return null;
			level = found.children;
		}
		return found;
	}
}

