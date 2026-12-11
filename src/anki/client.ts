/**
 * Minimal AnkiConnect (API v6) client. The HTTP transport is injected so the
 * client stays free of Obsidian imports (and testable against a fake Anki).
 */
export type Transport = (url: string, body: string) => Promise<{ status: number; text: string }>;

export class AnkiError extends Error {
	constructor(public kind: "unreachable" | "forbidden" | "api", message: string) {
		super(message);
		this.name = "AnkiError";
	}
}

export type Settled<T> = { ok: true; value: T } | { ok: false; error: string };

export interface NoteInfo {
	noteId: number;
	modelName: string;
	tags: string[];
	fields: Record<string, { value: string; order: number }>;
	cards: number[];
}

export interface CardInfo {
	cardId: number;
	note: number;
	deckName: string;
	queue: number;
	type: number;
	interval: number;
	reps: number;
	lapses: number;
}

export class AnkiClient {
	constructor(
		private cfg: () => { url: string; apiKey: string },
		private send: Transport
	) {}

	async invoke<T>(action: string, params?: Record<string, unknown>): Promise<T> {
		const { url, apiKey } = this.cfg();
		const payload: Record<string, unknown> = { action, version: 6 };
		if (params) payload.params = params;
		if (apiKey) payload.key = apiKey;
		let res: { status: number; text: string };
		try {
			res = await this.send(url, JSON.stringify(payload));
		} catch (e) {
			throw new AnkiError(
				"unreachable",
				`Anki ist nicht erreichbar (${url}). Läuft Anki mit dem AnkiConnect-Add-on (Code 2055492159)?`
			);
		}
		if (res.status === 403) {
			throw new AnkiError(
				"forbidden",
				"AnkiConnect lehnt die Anfrage ab (403). Prüfe den API-Schlüssel bzw. webCorsOriginList in der AnkiConnect-Konfiguration."
			);
		}
		let data: { result: T; error: string | null };
		try {
			data = JSON.parse(res.text);
		} catch {
			throw new AnkiError("api", `Unerwartete Antwort von AnkiConnect (HTTP ${res.status}).`);
		}
		if (data.error) throw new AnkiError("api", data.error);
		return data.result;
	}

	version() {
		return this.invoke<number>("version");
	}
	deckNames() {
		return this.invoke<string[]>("deckNames");
	}
	createDeck(deck: string) {
		return this.invoke<number>("createDeck", { deck });
	}
	modelNames() {
		return this.invoke<string[]>("modelNames");
	}
	modelFieldNames(modelName: string) {
		return this.invoke<string[]>("modelFieldNames", { modelName });
	}
	modelTemplates(modelName: string) {
		return this.invoke<Record<string, { Front: string; Back: string }>>("modelTemplates", { modelName });
	}
	createModel(p: {
		modelName: string;
		inOrderFields: string[];
		css: string;
		isCloze: boolean;
		cardTemplates: { Name: string; Front: string; Back: string }[];
	}) {
		return this.invoke<unknown>("createModel", p);
	}
	updateModelStyling(name: string, css: string) {
		return this.invoke<null>("updateModelStyling", { model: { name, css } });
	}
	updateModelTemplates(name: string, templates: Record<string, { Front: string; Back: string }>) {
		return this.invoke<null>("updateModelTemplates", { model: { name, templates } });
	}
	modelFieldAdd(modelName: string, fieldName: string) {
		return this.invoke<null>("modelFieldAdd", { modelName, fieldName });
	}
	storeMediaFile(filename: string, data: string) {
		return this.invoke<string>("storeMediaFile", { filename, data });
	}
	deleteNotes(notes: number[]) {
		return this.invoke<null>("deleteNotes", { notes });
	}
	notesInfo(notes: number[]) {
		return this.invoke<Partial<NoteInfo>[]>("notesInfo", { notes });
	}
	cardsInfo(cards: number[]) {
		return this.invoke<CardInfo[]>("cardsInfo", { cards });
	}
	guiBrowse(query: string) {
		return this.invoke<number[]>("guiBrowse", { query });
	}

	/** `multi` with per-action error isolation (one bad note must not abort the batch). */
	async multi<T = unknown>(actions: { action: string; params?: Record<string, unknown> }[]): Promise<Settled<T>[]> {
		if (!actions.length) return [];
		const raw = await this.invoke<unknown[]>("multi", { actions });
		return raw.map((entry): Settled<T> => {
			if (entry && typeof entry === "object" && !Array.isArray(entry) && "error" in entry && "result" in entry) {
				const e = entry as { result: T; error: string | null };
				return e.error ? { ok: false, error: e.error } : { ok: true, value: e.result };
			}
			return { ok: true, value: entry as T };
		});
	}

	/** Existing note IDs (notesInfo returns empty objects for unknown IDs). */
	async existingNoteIds(ids: number[]): Promise<Set<number>> {
		if (!ids.length) return new Set();
		const infos = await this.notesInfo(ids);
		return new Set(infos.filter((i) => i && typeof i.noteId === "number").map((i) => i.noteId as number));
	}
}
