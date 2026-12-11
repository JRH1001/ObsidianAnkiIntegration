import type { DesignId } from "./anki/design";

export interface ImageRef {
	/** Link target as written in the note (without #fragment / size). */
	target: string;
	/** File name inside Anki's media folder. */
	fileName: string;
}

export interface Rect {
	x: number;
	y: number;
	w: number;
	h: number;
	/** Cloze number: rects sharing a number become ONE card. */
	group: number;
}

interface CardBase {
	/** Stable identity inside one note (heading path, or heading path + image). */
	key: string;
	title: string;
	/** Plain-text ancestors, top-down (incl. note title if enabled). */
	context: string[];
	sourceHeading: string | null;
	warnings: string[];
	/** Used to detect renamed headings (same content, new key). */
	bodyHash: string;
	/** Hash of everything that is sent to Anki; detects changes. */
	srcHash: string;
	defaultEnabled: boolean;
}

export interface TextCard extends CardBase {
	kind: "text";
	frontHtml: string;
	backHtml: string;
	images: ImageRef[];
	hints: string[];
	/** Auto-generated card: back = list of sub-headings. */
	overview?: boolean;
}

export interface IoCard extends CardBase {
	kind: "io";
	imageFile: string;
	imageVaultPath: string;
	imageHash: string;
	occlusion: string;
	hideAll: boolean;
	rects: Rect[];
	headerHtml: string;
	backExtraHtml: string;
}

/** One table row as a cloze note: every learnable cell is its own cloze (c1..cn), one card each. */
export interface TableCard extends CardBase {
	kind: "table";
	/** Card header (breadcrumb + title), goes into the `Header` field. */
	headerHtml: string;
	/** Mini table (header + this row) with {{cN::…}} cells, goes into the `Text` field. */
	textHtml: string;
	/** Number of cloze cards this note generates. */
	clozeCount: number;
}

export type Card = TextCard | IoCard | TableCard;

export interface SyncRecord {
	uid: string;
	key: string;
	kind: "text" | "io" | "table";
	ankiNoteId: number;
	srcHash: string;
	bodyHash: string;
	deck: string;
	title: string;
	updated: number;
	/** IO only – lets us rebuild the card without re-drawing. */
	io?: { imageFile: string; imageVaultPath: string; imageHash: string; occlusion: string; hideAll: boolean };
}

export interface NoteState {
	deck?: string;
	records: SyncRecord[];
	/** IO keys the user decided not to occlude. */
	ioSkipped: string[];
}

export interface Settings {
	ankiUrl: string;
	apiKey: string;
	textModelName: string;
	ioModelName: string;
	includeNoteTitle: boolean;
	stripTrailingColon: boolean;
	boldHints: boolean;
	maxHints: number;
	parentOverview: boolean;
	ioHideAllDefault: boolean;
	tagPrefix: string;
	backlink: boolean;
	tableMode: "rows" | "whole";
	tableReverse: boolean;
	tableModelName: string;
	cardDesign: DesignId;
	recentDecks: string[];
}

export const DEFAULT_SETTINGS: Settings = {
	ankiUrl: "http://127.0.0.1:8765",
	apiKey: "",
	textModelName: "Obsidian Card",
	ioModelName: "Image Occlusion",
	includeNoteTitle: true,
	stripTrailingColon: true,
	boldHints: true,
	maxHints: 6,
	parentOverview: true,
	ioHideAllDefault: true,
	tagPrefix: "obsidian",
	backlink: true,
	tableMode: "rows",
	tableReverse: false,
	tableModelName: "Obsidian Table",
	cardDesign: "indigo",
	recentDecks: [],
};
