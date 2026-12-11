import type { AnkiClient } from "./client";
import { AnkiError } from "./client";
import { BACK_TEMPLATE, buildAnkiCss, FRONT_TEMPLATE, TABLE_BACK_TEMPLATE, TABLE_FRONT_TEMPLATE, type DesignId } from "./design";

export const TEXT_FIELDS = ["Front", "Back", "Source", "OKey"] as const;
export const TABLE_FIELDS = ["Text", "Header", "Source", "OKey"] as const;

export async function ensureTextModel(anki: AnkiClient, name: string, design: DesignId = "indigo"): Promise<void> {
	const names = await anki.modelNames();
	if (!names.includes(name)) {
		await anki.createModel({
			modelName: name,
			inOrderFields: [...TEXT_FIELDS],
			css: buildAnkiCss(design),
			isCloze: false,
			cardTemplates: [
				{
					Name: "Card 1",
					Front: FRONT_TEMPLATE,
					Back: BACK_TEMPLATE,
				},
			],
		});
		return;
	}
	const fields = await anki.modelFieldNames(name);
	for (const f of TEXT_FIELDS) {
		if (!fields.includes(f)) await anki.modelFieldAdd(name, f);
	}
}

export async function ensureTableModel(anki: AnkiClient, name: string, design: DesignId = "indigo"): Promise<void> {
	const names = await anki.modelNames();
	if (!names.includes(name)) {
		await anki.createModel({
			modelName: name,
			inOrderFields: [...TABLE_FIELDS],
			css: buildAnkiCss(design),
			isCloze: true,
			cardTemplates: [{ Name: "Cloze", Front: TABLE_FRONT_TEMPLATE, Back: TABLE_BACK_TEMPLATE }],
		});
		return;
	}
	const fields = await anki.modelFieldNames(name);
	for (const f of TABLE_FIELDS) {
		if (!fields.includes(f)) await anki.modelFieldAdd(name, f);
	}
}

/**
 * Applies the chosen design to every plugin note type that already exists (text + table).
 * Throws only if none of them exists yet.
 */
export async function updateModelDesigns(anki: AnkiClient, names: { text: string; table: string }, design: DesignId): Promise<string[]> {
	const existing = await anki.modelNames();
	const done: string[] = [];
	if (existing.includes(names.text)) {
		await updateTextModelDesign(anki, names.text, design);
		done.push(names.text);
	}
	if (existing.includes(names.table)) {
		const tpl = Object.keys(await anki.modelTemplates(names.table))[0] ?? "Cloze";
		await anki.updateModelTemplates(names.table, { [tpl]: { Front: TABLE_FRONT_TEMPLATE, Back: TABLE_BACK_TEMPLATE } });
		await anki.updateModelStyling(names.table, buildAnkiCss(design));
		done.push(names.table);
	}
	if (!done.length) throw new AnkiError("api", `Die Notiztypen „${names.text}“/„${names.table}“ existieren in Anki noch nicht – sie werden beim ersten Export angelegt.`);
	return done;
}

export interface IoModel {
	name: string;
	/** Field names by position: Occlusion, Image, Header, Back Extra, Comments. */
	occlusion: string;
	image: string;
	header: string | null;
	backExtra: string | null;
	comments: string | null;
}

/**
 * Anki localises the names of its stock note types AND their fields, so we
 * identify the Image Occlusion type by its card template and map fields by position.
 */
export async function findIoModel(anki: AnkiClient, preferred: string): Promise<IoModel> {
	const names = await anki.modelNames();
	const ordered = names.includes(preferred) ? [preferred, ...names.filter((n) => n !== preferred)] : names;
	for (const name of ordered) {
		let tpl: Record<string, { Front: string; Back: string }>;
		try {
			tpl = await anki.modelTemplates(name);
		} catch {
			continue;
		}
		const isIo = Object.values(tpl).some((t) =>
			/image-occlusion|imageOcclusion/.test((t.Front ?? "") + (t.Back ?? ""))
		);
		if (!isIo) continue;
		const f = await anki.modelFieldNames(name);
		if (f.length < 2) continue;
		return {
			name,
			occlusion: f[0],
			image: f[1],
			header: f[2] ?? null,
			backExtra: f[3] ?? null,
			comments: f[4] ?? null,
		};
	}
	throw new AnkiError(
		"api",
		"In Anki wurde kein „Image Occlusion“-Notiztyp gefunden. Dafür wird Anki ≥ 23.10 benötigt (Notiztypen → Hinzufügen → „Image Occlusion“)."
	);
}

/** Re-applies the current card design (CSS + templates) to an existing text note type. */
export async function updateTextModelDesign(anki: AnkiClient, name: string, design: DesignId = "indigo"): Promise<void> {
	const names = await anki.modelNames();
	if (!names.includes(name)) throw new AnkiError("api", `Notiztyp „${name}“ existiert in Anki noch nicht – er wird beim ersten Export angelegt.`);
	const tpl = Object.keys(await anki.modelTemplates(name))[0] ?? "Card 1";
	await anki.updateModelTemplates(name, { [tpl]: { Front: FRONT_TEMPLATE, Back: BACK_TEMPLATE } });
	await anki.updateModelStyling(name, buildAnkiCss(design));
}
