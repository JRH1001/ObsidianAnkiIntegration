import { AnkiClient } from "../src/anki/client";

interface Model { css?: string; cloze?: boolean; fields: string[]; templates: Record<string, { Front: string; Back: string }> }
interface FakeNote { id: number; model: string; deck: string; fields: Record<string, string>; tags: string[] }

/** In-memory AnkiConnect stand-in; strict about the payload shapes from the API docs. */
export class FakeAnki {
	decks = new Set(["Default"]);
	models = new Map<string, Model>();
	notes = new Map<number, FakeNote>();
	media = new Map<string, string>();
	calls: string[] = [];
	failAdd: (fields: Record<string, string>) => string | null = () => null;
	private next = 1000;

	/**
	 * `localisedIo`: Anki localises the names of stock note types AND their fields (here: German),
	 * so the German names below are intentional; they test that the plugin finds the Image Occlusion type anyway.
	 */
	constructor(localisedIo = true) {
		this.models.set("Einfach", { fields: ["Vorderseite", "Rückseite"], templates: { "Karte 1": { Front: "{{Vorderseite}}", Back: "{{FrontSide}}" } } });
		this.models.set(localisedIo ? "Bildverdeckung" : "Image Occlusion", {
			fields: localisedIo ? ["Verdeckung", "Bild", "Kopfzeile", "Zusatz", "Kommentare"] : ["Occlusion", "Image", "Header", "Back Extra", "Comments"],
			templates: { "Karte 1": { Front: `<div id="image-occlusion-container">{{Image}}</div><script>anki.imageOcclusion.setup()</script>`, Back: "" } },
		});
	}

	client(): AnkiClient {
		return new AnkiClient(
			() => ({ url: "http://127.0.0.1:8765", apiKey: "" }),
			async (_u, body) => ({ status: 200, text: JSON.stringify(this.handle(JSON.parse(body))) })
		);
	}

	private handle(req: { action: string; version: number; params?: any }): { result: unknown; error: string | null } {
		if (req.version !== 6) return { result: null, error: "unsupported version" };
		this.calls.push(req.action);
		try {
			return { result: this.run(req.action, req.params ?? {}), error: null };
		} catch (e) {
			return { result: null, error: (e as Error).message };
		}
	}

	private run(action: string, p: any): unknown {
		switch (action) {
			case "version": return 6;
			case "deckNames": return [...this.decks];
			case "createDeck": this.decks.add(p.deck); return 1;
			case "modelNames": return [...this.models.keys()];
			case "modelFieldNames": return this.model(p.modelName).fields;
			case "modelTemplates": return this.model(p.modelName).templates;
			case "createModel":
				if (!p.modelName || !Array.isArray(p.inOrderFields) || !Array.isArray(p.cardTemplates) || typeof p.css !== "string" || typeof p.isCloze !== "boolean") throw new Error("bad createModel params");
				this.models.set(p.modelName, { css: p.css, cloze: p.isCloze, fields: p.inOrderFields, templates: Object.fromEntries(p.cardTemplates.map((t: any) => [t.Name, { Front: t.Front, Back: t.Back }])) });
				return {};
			case "updateModelStyling":
				if (typeof p.model?.name !== "string" || typeof p.model?.css !== "string") throw new Error("bad updateModelStyling params");
				this.model(p.model.name).css = p.model.css; return null;
			case "updateModelTemplates": {
				const m = this.model(p.model.name);
				for (const [k, v] of Object.entries<any>(p.model.templates)) {
					if (!(k in m.templates)) throw new Error(`template ${k} not found`);
					m.templates[k] = { Front: v.Front, Back: v.Back };
				}
				return null;
			}
			case "modelFieldAdd": this.model(p.modelName).fields.push(p.fieldName); return null;
			case "storeMediaFile":
				if (!p.filename || typeof p.data !== "string") throw new Error("bad storeMediaFile params");
				this.media.set(p.filename, p.data); return p.filename;
			case "addNote": {
				const n = p.note;
				const m = this.model(n.modelName);
				if (!this.decks.has(n.deckName)) throw new Error(`deck was not found: ${n.deckName}`);
				for (const k of Object.keys(n.fields)) if (!m.fields.includes(k)) throw new Error(`field ${k} not in model`);
				if (!n.fields[m.fields[0]]) throw new Error("cannot create note because it is empty");
				if (m.cloze && !/\{\{c\d+::[\s\S]*?\}\}/.test(Object.values<string>(n.fields).join(" "))) throw new Error("Note has no cloze deletions");
				const err = this.failAdd(n.fields); if (err) throw new Error(err);
				const id = this.next++;
				this.notes.set(id, { id, model: n.modelName, deck: n.deckName, fields: { ...n.fields }, tags: n.tags ?? [] });
				return id;
			}
			case "updateNoteFields": {
				const n = this.notes.get(p.note.id); if (!n) throw new Error(`Note was not found: ${p.note.id}`);
				Object.assign(n.fields, p.note.fields); return null;
			}
			case "notesInfo": return p.notes.map((id: number) => {
				const n = this.notes.get(id);
				return n ? { noteId: id, modelName: n.model, tags: n.tags, fields: Object.fromEntries(Object.entries(n.fields).map(([k, v], i) => [k, { value: v, order: i }])), cards: [id * 10] } : {};
			});
			case "deleteNotes": for (const id of p.notes) this.notes.delete(id); return null;
			case "multi": return p.actions.map((a: any) => this.handle({ action: a.action, version: 6, params: a.params }));
			default: throw new Error(`unsupported action: ${action}`);
		}
	}
	private model(name: string): Model {
		const m = this.models.get(name);
		if (!m) throw new Error(`model was not found: ${name}`);
		return m;
	}
}
