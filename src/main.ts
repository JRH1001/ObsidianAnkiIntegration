import { Editor, MarkdownView, Notice, Plugin, TFile, requestUrl } from "obsidian";
import { AnkiClient, AnkiError, type Transport } from "./anki/client";
import { parseOcclusion } from "./anki/io";
import { updateModelDesigns } from "./anki/model";
import { buildIoCard, buildTextCards, ioKey, isImageOnly } from "./cards/build";
import { findEmbedTargets } from "./parser/render";
import { splitNote } from "./parser/note";
import { executeSync } from "./sync/execute";
import { planSync } from "./sync/plan";
import { NoteToAnkiSettingTab } from "./settings";
import TEMPLATE from "../docs/note-template.md";
import { DEFAULT_SETTINGS, type IoCard, type NoteState, type Settings, type SyncRecord, type TextCard } from "./types";
import { OverviewModal } from "./ui/overview";
import { runReview } from "./ui/review";
import { pushRecent } from "./ui/deckTree";
import { runIoEditor, type IoItem } from "./ui/ioEditor";
import { extOf, hashBytes, IMAGE_EXTS } from "./util";

interface Persisted {
	settings: Settings;
	notes: Record<string, NoteState>;
}

interface Media {
	fileName: string;
	vaultPath: string;
	hash: string;
}

const transport: Transport = async (url, body) => {
	const r = await requestUrl({ url, method: "POST", contentType: "application/json", body, throw: false });
	return { status: r.status, text: r.text };
};

export default class NoteToAnki extends Plugin {
	settings: Settings = { ...DEFAULT_SETTINGS };
	notes: Record<string, NoteState> = {};
	private statusEl: HTMLElement | null = null;
	private busy = false;

	async onload() {
		const raw = ((await this.loadData()) ?? {}) as Partial<Persisted>;
		this.settings = { ...DEFAULT_SETTINGS, ...raw.settings };
		this.notes = raw.notes ?? {};

		this.addSettingTab(new NoteToAnkiSettingTab(this.app, this));
		this.addRibbonIcon("layers", "Export to Anki", () => this.runForActive(false));

		this.addCommand({
			id: "export-note",
			name: "Export active note to Anki",
			checkCallback: (checking) => this.withMarkdown(checking, () => this.runForActive(false)),
		});
		this.addCommand({
			id: "export-note-reedit-images",
			name: "Export active note to Anki (edit all images again)",
			checkCallback: (checking) => this.withMarkdown(checking, () => this.runForActive(true)),
		});
		this.addCommand({
			id: "overview",
			name: "Show Anki overview for active note",
			checkCallback: (checking) => this.withMarkdown(checking, () => this.showOverview()),
		});
		this.addCommand({
			id: "update-design",
			name: "Update Anki card design (note type styling)",
			callback: () => this.updateDesign(),
		});
		this.addCommand({
			id: "insert-template",
			name: "Insert Anki note template",
			editorCallback: (editor: Editor) => editor.replaceSelection(TEMPLATE),
		});

		this.statusEl = this.addStatusBarItem();
		this.registerEvent(this.app.workspace.on("active-leaf-change", () => this.updateStatus()));
		this.registerEvent(
			this.app.vault.on("rename", async (f, oldPath) => {
				if (this.notes[oldPath]) {
					this.notes[f.path] = this.notes[oldPath];
					delete this.notes[oldPath];
					await this.persist();
				}
			})
		);
		this.app.workspace.onLayoutReady(() => this.updateStatus());
	}

	// ------------------------------------------------------------ infrastructure
	anki(): AnkiClient {
		return new AnkiClient(() => ({ url: this.settings.ankiUrl, apiKey: this.settings.apiKey }), transport);
	}
	async saveSettings() {
		await this.persist();
	}
	private async persist() {
		await this.saveData({ settings: this.settings, notes: this.notes } satisfies Persisted);
		this.updateStatus();
	}
	private noteState(path: string): NoteState {
		return (this.notes[path] ??= { records: [], ioSkipped: [] });
	}
	private withMarkdown(checking: boolean, fn: () => void): boolean {
		const ok = !!this.app.workspace.getActiveViewOfType(MarkdownView)?.file;
		if (ok && !checking) fn();
		return ok;
	}
	private updateStatus() {
		if (!this.statusEl) return;
		const f = this.app.workspace.getActiveFile();
		const n = f ? this.notes[f.path]?.records.length ?? 0 : 0;
		this.statusEl.setText(n ? `Anki: ${n} Karten` : "");
	}

	private activeFile(): { file: TFile; md: Promise<string> } | null {
		const view = this.app.workspace.getActiveViewOfType(MarkdownView);
		if (!view?.file) {
			new Notice("Öffne zuerst eine Markdown-Notiz.");
			return null;
		}
		return { file: view.file, md: Promise.resolve(view.editor.getValue()) };
	}

	private fail(e: unknown) {
		const msg = e instanceof AnkiError || e instanceof Error ? e.message : String(e);
		new Notice(`Note to Anki: ${msg}`, 10000);
		console.error("[note-to-anki]", e);
	}

	// --------------------------------------------------------------------- media
	private async resolveMedia(md: string, from: TFile): Promise<Map<string, Media>> {
		const out = new Map<string, Media>();
		for (const target of findEmbedTargets(md)) {
			const ext = extOf(target);
			if (!IMAGE_EXTS.has(ext) || /^https?:/i.test(target)) continue;
			const tf = this.app.metadataCache.getFirstLinkpathDest(target, from.path);
			if (!tf) continue;
			const hash = hashBytes(new Uint8Array(await this.app.vault.readBinary(tf)));
			out.set(target, { fileName: `n2a-${hash}.${tf.extension.toLowerCase()}`, vaultPath: tf.path, hash });
		}
		return out;
	}

	// ----------------------------------------------------------------- the flow
	async runForActive(reeditImages: boolean) {
		const a = this.activeFile();
		if (!a) return;
		if (this.busy) {
			new Notice("Ein Export läuft bereits.");
			return;
		}
		this.busy = true;
		const progress = new Notice("Note to Anki: Notiz wird analysiert …", 0);
		try {
			await this.exportNote(a.file, await a.md, reeditImages, progress);
		} catch (e) {
			this.fail(e);
		} finally {
			progress.hide();
			this.busy = false;
		}
	}

	private async exportNote(file: TFile, md: string, reedit: boolean, progress: Notice) {
		const s = this.settings;
		const noteTitle = file.basename;

		// 1+2: parse the hierarchy and build text cards
		const media = await this.resolveMedia(md, file);
		const byFile = new Map([...media.values()].map((m) => [m.fileName, m]));
		const { cards: textCards, tableCards, issues } = buildTextCards(
			splitNote(md),
			{
				media: (t) => (media.has(t) ? { fileName: media.get(t)!.fileName } : null),
				tables: { mode: s.tableMode, reverse: s.tableReverse },
			},
			{ noteTitle, includeNoteTitle: s.includeNoteTitle, stripTrailingColon: s.stripTrailingColon, boldHints: s.boldHints, maxHints: s.maxHints, parentOverview: s.parentOverview }
		);
		if (!textCards.length && !tableCards.length) {
			new Notice("Keine Karten gefunden: Die Notiz hat keine Überschriften mit Inhalt.");
			return;
		}

		// fail fast if Anki is not reachable (before the user draws any rectangles)
		const anki = this.anki();
		await anki.version();
		const state = this.noteState(file.path);
		const existing = await anki.existingNoteIds(state.records.map((r) => r.ankiNoteId));

		// 3: images -> occlusion editor
		progress.hide();
		const io = await this.collectIoCards(textCards, byFile, state, reedit);
		if (!io) return;
		const allCards = [...textCards, ...tableCards, ...io.cards];

		const ioParents = new Set(io.cards.map((c) => c.key.split("§io§")[0]));
		for (const t of textCards) {
			if (isImageOnly(t) && ioParents.has(t.key)) t.defaultEnabled = false; // would just duplicate the IO card
		}

		// 4+5: review list, deck choice
		const plan = planSync(allCards, state.records, existing);
		const mediaPaths = new Map([...byFile.values()].map((m) => [m.fileName, m.vaultPath]));
		const decks = await anki.deckNames();
		const out = await runReview(this.app, {
			noteTitle,
			rows: plan.rows,
			orphans: plan.orphans,
			issues,
			decks: decks.sort((x, y) => x.localeCompare(y)),
			defaultDeck: state.deck ?? "",
			recentDecks: s.recentDecks,
			design: s.cardDesign,
			mediaPaths,
			editIo: async (card) => {
				const parent = textCards.find((t) => t.key === card.key.split("§io§")[0]);
				const f = this.app.vault.getFileByPath(card.imageVaultPath);
				if (!parent || !f) return null;
				const res = await runIoEditor(
					this.app,
					[{ key: card.key, file: f, title: card.title, context: card.context, prefill: { rects: card.rects, hideAll: card.hideAll } }],
					s.ioHideAllDefault
				);
				const d = res?.get(card.key);
				return d && d.action === "add"
					? buildIoCard(parent, { imageFile: card.imageFile, imageVaultPath: card.imageVaultPath, imageHash: card.imageHash }, d.rects, d.hideAll)
					: null;
			},
		});
		if (!out) return;

		// 6: write to Anki and remember IDs
		const working = new Notice("Note to Anki: Übertrage Karten …", 0);
		try {
			const res = await executeSync(anki, {
				rows: out.rows,
				orphansToDelete: out.deleteOrphans,
				existingRecords: state.records,
				deck: out.deck,
				notePath: file.path,
				noteTitle,
				vaultName: this.app.vault.getName(),
				settings: s,
				media: new Map(mediaPaths),
				loadMedia: async (p) => {
					const f = this.app.vault.getFileByPath(p);
					if (!f) throw new Error(`Datei nicht gefunden: ${p}`);
					return this.app.vault.readBinary(f);
				},
				onProgress: (d, t, label) => working.setMessage(`Note to Anki: ${d}/${t} · ${label}`),
			});
			state.records = res.records;
			state.deck = out.deck;
			s.recentDecks = pushRecent(s.recentDecks, out.deck);
			state.ioSkipped = [...new Set([...state.ioSkipped.filter((k) => !io.unskipped.has(k)), ...io.newlySkipped])];
			await this.persist();
			const parts = [`${res.added} neu`, `${res.updated} aktualisiert`];
			if (res.deleted) parts.push(`${res.deleted} gelöscht`);
			new Notice(`${res.errors.length ? "⚠" : "✔"} Anki (${out.deck}): ${parts.join(", ")}${res.errors.length ? `, ${res.errors.length} Fehler` : ""}`, 8000);
			if (res.errors.length) {
				console.error("[note-to-anki] Fehler beim Export:\n" + res.errors.join("\n"));
				new Notice(res.errors.slice(0, 3).join("\n"), 12000);
			}
		} finally {
			working.hide();
		}
	}

	/** Builds IO cards from stored data + new editor decisions. Returns null if the user cancelled. */
	private async collectIoCards(
		textCards: TextCard[],
		byFile: Map<string, Media>,
		state: NoteState,
		reedit: boolean
	): Promise<{ cards: IoCard[]; newlySkipped: Set<string>; unskipped: Set<string> } | null> {
		const cards = new Map<string, IoCard>();
		const queue: IoItem[] = [];
		const meta = new Map<string, { parent: TextCard; m: Media }>();

		const candidates: { key: string; parent: TextCard; m: Media }[] = [];
		for (const t of textCards) {
			for (const img of t.images) {
				const m = byFile.get(img.fileName);
				if (!m) continue;
				const key = ioKey(t.key, m.hash);
				if (meta.has(key)) continue;
				meta.set(key, { parent: t, m });
				candidates.push({ key, parent: t, m });
			}
		}
		const currentKeys = new Set(candidates.map((c) => c.key));
		const reused = new Set<string>();
		for (const { key, parent: t, m } of candidates) {
			// exact key, or (heading renamed/moved) a stored occlusion of the very same image that no other card claims
			const rec =
				state.records.find((r) => r.key === key && r.kind === "io" && r.io) ??
				state.records.find((r) => r.kind === "io" && r.io?.imageHash === m.hash && !currentKeys.has(r.key) && !reused.has(r.uid));
			if (rec) reused.add(rec.uid);
			const stored = rec?.io ? parseOcclusion(rec.io.occlusion) : null;
			if (stored && !reedit) {
				cards.set(key, buildIoCard(t, m2src(m), stored.rects, stored.hideAll));
			} else if (state.ioSkipped.includes(key) && !reedit) {
				continue;
			} else {
				const f = this.app.vault.getFileByPath(m.vaultPath);
				if (f) queue.push({ key, file: f, title: t.title, context: t.context, prefill: stored ?? undefined });
			}
		}

		const newlySkipped = new Set<string>();
		const unskipped = new Set<string>();
		if (queue.length) {
			const decisions = await runIoEditor(this.app, queue, this.settings.ioHideAllDefault);
			if (!decisions) return null;
			for (const q of queue) {
				const d = decisions.get(q.key);
				const { parent, m } = meta.get(q.key)!;
				if (d?.action === "add") {
					cards.set(q.key, buildIoCard(parent, m2src(m), d.rects, d.hideAll));
					unskipped.add(q.key);
				} else if (q.prefill) {
					cards.set(q.key, buildIoCard(parent, m2src(m), q.prefill.rects, q.prefill.hideAll)); // re-edit skipped: keep existing
				} else {
					newlySkipped.add(q.key);
				}
			}
		}
		return { cards: [...cards.values()], newlySkipped, unskipped };
	}

	/** Writes the selected design (CSS + templates) into the Anki note type. `quiet` = called from the settings dropdown. */
	async updateDesign(quiet = false) {
		try {
			await updateModelDesigns(this.anki(), { text: this.settings.textModelName, table: this.settings.tableModelName }, this.settings.cardDesign);
			new Notice(`Kartendesign „${this.settings.cardDesign}“ in Anki angewendet.`);
		} catch (e) {
			if (!quiet) return this.fail(e);
			const unreachable = e instanceof AnkiError && e.kind === "unreachable";
			new Notice(
				unreachable
					? "Design gespeichert. Anki ist gerade nicht erreichbar – wende es später über „Aktualisieren“ in den Einstellungen an."
					: "Design gespeichert. Der Notiztyp wird beim ersten Export mit diesem Design angelegt."
			);
		}
	}

	// ------------------------------------------------------------------ overview
	private async showOverview() {
		const a = this.activeFile();
		if (!a) return;
		const records: SyncRecord[] = this.notes[a.file.path]?.records ?? [];
		const all = Object.values(this.notes);
		new OverviewModal(this.app, {
			title: a.file.basename,
			records,
			vaultNoteCount: all.filter((n) => n.records.length).length,
			vaultCardCount: all.reduce((n, x) => n + x.records.length, 0),
			anki: this.anki(),
		}).open();
	}
}

function m2src(m: Media) {
	return { imageFile: m.fileName, imageVaultPath: m.vaultPath, imageHash: m.hash };
}
