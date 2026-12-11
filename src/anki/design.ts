/**
 * Card designs. Each design is a light + night rule list; the same lists drive
 * the real Anki note type CSS and a scoped copy used for previews. All designs
 * share the same card templates and HTML classes, so switching is CSS-only.
 *
 *  - indigo: dark gradient header with breadcrumb chips, ▸ bullets, indigo accents
 *  - cabin:  "Rainy Cabin" theme – Spectral serif, lamp-amber accent, piano-key divider,
 *            marker-pen highlighting for bold text, grey morning (light) / forest night (dark)
 */

const ROOT = "@root";

interface Rule {
	sel: string[];
	css: string;
}

const INDIGO_LIGHT: Rule[] = [
	{
		sel: [ROOT],
		css: `font-family: 'Inter', 'Segoe UI', system-ui, sans-serif; font-size: 15px; line-height: 1.6; color: #1a1a2e; background: #f8f9fe; padding: 0; max-width: 680px; margin: 0 auto; text-align: left;`,
	},
	{
		sel: [".card-header"],
		css: `background: linear-gradient(135deg, #1a1a2e 0%, #16213e 60%, #0f3460 100%); padding: 18px 22px 16px; position: relative; overflow: hidden;`,
	},
	{
		sel: [".card-header::after"],
		css: `content: ''; position: absolute; bottom: 0; left: 0; right: 0; height: 3px; background: linear-gradient(90deg, #5e72e4, #a78bfa, #38bdf8);`,
	},
	{ sel: [".breadcrumb"], css: `display: flex; flex-wrap: wrap; align-items: center; gap: 3px; margin-bottom: 9px;` },
	{
		sel: [".breadcrumb .crumb"],
		css: `font-size: 10px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: rgba(255,255,255,.55); background: rgba(255,255,255,.1); border-radius: 4px; padding: 2px 7px;`,
	},
	{ sel: [".breadcrumb .sep"], css: `color: rgba(255,255,255,.25); font-size: 10px;` },
	{
		sel: [".card-title"],
		css: `font-size: 1.25em; font-weight: 700; color: #ffffff; letter-spacing: -.01em; line-height: 1.3; margin: 0; text-shadow: 0 1px 3px rgba(0,0,0,.3);`,
	},
	{ sel: [".card-hint"], css: `margin-top: 6px; font-size: 12.5px; color: rgba(255,255,255,.6);` },
	{
		sel: [".card-body"],
		css: `background: #ffffff; padding: 16px 20px 18px; border: 1px solid #e8eaf6; border-top: none;`,
	},
	{ sel: [".card-source"], css: `padding: 8px 20px 0; font-size: 11px; text-align: right;` },
	{ sel: [".card-source a"], css: `color: #7c86e0; text-decoration: none;` },
	{ sel: ["hr"], css: `border: none; border-top: 2px solid #e8eaf6; margin: 0;` },
	{ sel: ["ul"], css: `margin: 0; padding-left: 1.25em; list-style-type: none;` },
	{ sel: ["ol"], css: `margin: 0; padding-left: 1.6em;` },
	{
		sel: ["ul > li"],
		css: `position: relative; padding: 4px 0 4px 4px; border-bottom: 1px solid #f0f0f8; font-size: 14.5px; line-height: 1.55; color: #1a1a2e;`,
	},
	{ sel: ["ol > li"], css: `padding: 3px 0; font-size: 14.5px; color: #1a1a2e;` },
	{ sel: ["ul > li:last-child"], css: `border-bottom: none;` },
	{ sel: ["ul > li::before"], css: `content: "▸"; position: absolute; left: -1.1em; color: #7c86e0; font-size: .8em; top: 6px;` },
	{ sel: ["ul ul"], css: `margin: 3px 0 2px 0; padding-left: 1.1em; border-left: 2px solid #e8eaf6;` },
	{ sel: ["ul ul > li"], css: `font-size: 13.5px; color: #3a3a5c; border-bottom: none; padding: 2px 0 2px 4px;` },
	{ sel: ["ul ul > li::before"], css: `content: "–"; color: #a0a8e0;` },
	{ sel: ["ul ul ul > li::before"], css: `content: "·";` },
	{ sel: ["b", "strong"], css: `color: #3730a3; font-weight: 600;` },
	{ sel: ["em", "i"], css: `color: #5e5e8a; font-style: italic;` },
	{ sel: ["mark"], css: `background: #fef3c7; color: inherit; border-radius: 3px; padding: 0 2px;` },
	{
		sel: ["code"],
		css: `background: #eef0ff; color: #3730a3; border-radius: 4px; padding: 1px 6px; font-size: .87em; font-family: 'JetBrains Mono', 'Fira Mono', monospace;`,
	},
	{ sel: ["pre"], css: `background: #eef0ff; border-radius: 8px; padding: 10px 12px; overflow-x: auto; text-align: left;` },
	{ sel: ["pre code"], css: `background: none; padding: 0;` },
	{ sel: ["blockquote"], css: `margin: 6px 0; padding: 2px 0 2px 12px; border-left: 3px solid #a0a8e0; color: #3a3a5c;` },
	{ sel: ["table"], css: `border-collapse: collapse; margin: 6px 0; font-size: 13.5px;` },
	{ sel: ["th", "td"], css: `border: 1px solid #e8eaf6; padding: 4px 10px;` },
	{ sel: ["th"], css: `background: #eef0ff; color: #3730a3;` },
	{
		sel: ["img"],
		css: `max-width: 100%; height: auto; border-radius: 8px; margin: 8px 0 4px; box-shadow: 0 2px 12px rgba(0,0,0,.08); display: block;`,
	},
	{ sel: [".cloze"], css: `font-weight: 700; color: #3730a3; background: #e6e9ff; border-radius: 4px; padding: 0 .3em;` },
	{ sel: [".n2a-table-wrap"], css: `overflow-x: auto; margin: 2px 0;` },
	{ sel: [".n2a-table"], css: `width: 100%; margin: 0;` },
	{ sel: [".n2a-table td.key", ".n2a-table th.key"], css: `font-weight: 600;` },
];

const INDIGO_NIGHT: Rule[] = [
	{ sel: [ROOT], css: `background: #0d1117; color: #e6edf3;` },
	{ sel: [".card-header"], css: `background: linear-gradient(135deg, #0d1117 0%, #161b22 100%);` },
	{ sel: [".card-body"], css: `background: #161b22; border-color: #30363d;` },
	{ sel: [".breadcrumb .crumb"], css: `background: rgba(255,255,255,.08); color: rgba(255,255,255,.4);` },
	{ sel: ["ul > li"], css: `color: #e6edf3; border-bottom-color: #21262d;` },
	{ sel: ["ol > li"], css: `color: #e6edf3;` },
	{ sel: ["ul ul"], css: `border-left-color: #30363d;` },
	{ sel: ["ul ul > li"], css: `color: #8b949e;` },
	{ sel: ["b", "strong"], css: `color: #a5b4fc;` },
	{ sel: ["em", "i"], css: `color: #7dd3fc;` },
	{ sel: ["mark"], css: `background: #473b12; color: #f0e6c0;` },
	{ sel: ["code"], css: `background: #1f2937; color: #a5b4fc;` },
	{ sel: ["pre"], css: `background: #1f2937;` },
	{ sel: ["blockquote"], css: `border-left-color: #555e8a; color: #8b949e;` },
	{ sel: ["th", "td"], css: `border-color: #30363d;` },
	{ sel: ["th"], css: `background: #1f2937; color: #a5b4fc;` },
	{ sel: ["hr"], css: `border-top-color: #30363d;` },
	{ sel: ["ul > li::before"], css: `color: #6e7edb;` },
	{ sel: ["ul ul > li::before"], css: `color: #555e8a;` },
	{ sel: [".card-source a"], css: `color: #6e7edb;` },
	{ sel: [".cloze"], css: `color: #c7d2fe; background: #2a3157;` },
];


const CABIN_HAND = `'Caveat', 'Segoe Print', 'Bradley Hand', cursive`;
const CABIN_MONO = `'IBM Plex Mono', 'SF Mono', Menlo, Consolas, monospace`;

const CABIN_LIGHT: Rule[] = [
	{
		sel: [ROOT],
		css:
			// palette: the grey morning after the rain
			`--rc-room: #eef0e8; --rc-pine: #e2e7de; --rc-bough: #c9d2c8; --rc-field: #f7f8f3;` +
			` --rc-ink: #1f3135; --rc-mist: #51676a; --rc-fog: #6f8386;` +
			` --rc-lamp: #9a5d14; --rc-lamp-rgb: 154, 93, 20; --rc-moss: #4d7240; --rc-moss-rgb: 77, 114, 64;` +
			` --rc-rain: #3b6a80; --rc-rain-rgb: 59, 106, 128; --rc-ember-rgb: 169, 72, 44; --rc-veil-rgb: 31, 49, 53;` +
			` --rc-keys-white: #fcfdf8; --rc-keys-black: #1f3135;` +
			// marker pen + glow strengths
			` --rc-marker-rgb: 236, 170, 64; --rc-marker-a: .46; --rc-bold-ink: #2b1c06; --rc-glow: 0; --rc-fringe: 0; --rc-lampglow: .08;` +
			` font-family: 'Spectral', 'Iowan Old Style', 'Palatino Linotype', Georgia, serif; font-size: 18px; line-height: 1.72;` +
			` color: var(--rc-ink); background: radial-gradient(110% 70% at 100% 0%, rgba(var(--rc-lamp-rgb), var(--rc-lampglow)), transparent 60%), var(--rc-room);` +
			` padding: 22px 26px 20px; max-width: 680px; margin: 0 auto; text-align: left;`,
	},
	{ sel: [".card-header"], css: `padding: 2px 0 6px; position: relative;` },
	{ sel: [".breadcrumb"], css: `display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; margin-bottom: 8px;` },
	{
		sel: [".breadcrumb .crumb"],
		css:
			`font-family: ${CABIN_HAND}; font-weight: 500; font-size: 1.1em; line-height: 1.25; color: var(--rc-moss);` +
			` background: rgba(var(--rc-moss-rgb), .12); border: 1px solid rgba(var(--rc-moss-rgb), .28); border-radius: 2em; padding: .05em .65em;`,
	},
	{ sel: [".breadcrumb .sep"], css: `color: rgba(var(--rc-lamp-rgb), .7); font-size: .9em;` },
	{
		sel: [".card-title"],
		css:
			`font-size: 1.75em; font-weight: 300; line-height: 1.2; color: var(--rc-ink); margin: 0;` +
			` text-shadow: -.6px 0 rgba(var(--rc-ember-rgb), var(--rc-fringe)), .6px 0 rgba(var(--rc-rain-rgb), var(--rc-fringe)), 0 0 .75em rgba(var(--rc-lamp-rgb), calc(var(--rc-glow) * .45));`,
	},
	{ sel: [".card-hint"], css: `margin-top: 2px; font-family: ${CABIN_HAND}; font-weight: 500; font-size: 1.3em; line-height: 1.25; color: var(--rc-lamp);` },
	{ sel: [".card-body"], css: `padding: 0 0 2px;` },
	{ sel: [".card-source"], css: `margin-top: 18px; font-family: ${CABIN_HAND}; font-weight: 500; font-size: 1.05em; text-align: right;` },
	{ sel: [".card-source a"], css: `color: var(--rc-fog); text-decoration: none;` },
	{
		// a short run of piano keys, fading out at both ends (as in the theme)
		sel: ["hr"],
		css:
			`display: block; width: min(100%, 22rem); height: 15px; margin: 1.1em auto 1.3em; border: 0; border-radius: 0 0 3px 3px; opacity: .8;` +
			` background: linear-gradient(90deg, transparent 0 10px, var(--rc-keys-black) 10px 18px, transparent 18px 24px, var(--rc-keys-black) 24px 32px,` +
			` transparent 32px 52px, var(--rc-keys-black) 52px 60px, transparent 60px 66px, var(--rc-keys-black) 66px 74px, transparent 74px 80px,` +
			` var(--rc-keys-black) 80px 88px, transparent 88px 98px) top left / 98px 62% repeat-x,` +
			` repeating-linear-gradient(90deg, var(--rc-keys-white) 0 13px, rgba(var(--rc-veil-rgb), .35) 13px 14px);` +
			` -webkit-mask-image: linear-gradient(90deg, transparent, #000 16%, #000 84%, transparent); mask-image: linear-gradient(90deg, transparent, #000 16%, #000 84%, transparent);`,
	},
	{ sel: ["ul"], css: `margin: 0; padding-left: 1.25em; list-style: none;` },
	{ sel: ["ol"], css: `margin: 0; padding-left: 1.7em;` },
	{ sel: ["ul > li", "ol > li"], css: `position: relative; margin: .28em 0; padding-left: .1em;` },
	{ sel: ["ol > li::marker"], css: `color: rgba(var(--rc-lamp-rgb), .85);` },
	{ sel: ["ul > li::before"], css: `content: "•"; position: absolute; left: -1.05em; color: rgba(var(--rc-lamp-rgb), .8);` },
	{ sel: ["ul ul"], css: `margin: .1em 0;` },
	{ sel: ["ul ul > li::before"], css: `content: "◦";` },
	{ sel: ["ul ul ul > li::before"], css: `content: "·";` },
	{
		// bold = key term: hand-drawn marker swipe + faint lamp glow + thin underline
		sel: ["b", "strong"],
		css:
			`font-weight: 600; color: var(--rc-bold-ink); padding: .04em .34em; margin: 0 -.04em;` +
			` background: linear-gradient(90deg, rgba(var(--rc-lamp-rgb), .75), rgba(var(--rc-lamp-rgb), .75)) 50% 90% / 94% 2px no-repeat,` +
			` linear-gradient(104deg, rgba(var(--rc-marker-rgb), 0) .9%, rgba(var(--rc-marker-rgb), var(--rc-marker-a)) 2.4%,` +
			` rgba(var(--rc-marker-rgb), calc(var(--rc-marker-a) * .62)) 96%, rgba(var(--rc-marker-rgb), 0) 98%);` +
			` border-radius: .6em .2em .65em .25em / .3em .55em .25em .6em;` +
			` -webkit-box-decoration-break: clone; box-decoration-break: clone;` +
			` text-shadow: 0 0 .8em rgba(var(--rc-lamp-rgb), var(--rc-glow));`,
	},
	{ sel: ["em", "i"], css: `color: var(--rc-rain); font-style: italic;` },
	{ sel: ["mark"], css: `background: rgba(var(--rc-lamp-rgb), .26); color: inherit; border-radius: 2px; padding: 0 .15em; box-shadow: 0 0 .9em rgba(var(--rc-lamp-rgb), .22);` },
	{
		sel: ["code"],
		css: `font-family: ${CABIN_MONO}; font-size: .84em; background: var(--rc-field); color: var(--rc-ink); border: 1px solid rgba(var(--rc-veil-rgb), .16); border-radius: 4px; padding: .1em .4em;`,
	},
	{ sel: ["pre"], css: `background: var(--rc-field); border: 1px solid rgba(var(--rc-veil-rgb), .16); border-radius: 8px; padding: .6em .8em; overflow-x: auto; text-align: left;` },
	{ sel: ["pre code"], css: `background: none; border: 0; padding: 0;` },
	{ sel: ["blockquote"], css: `margin: .6em 0; padding: .1em 0 .1em 1em; border-left: 2px solid rgba(var(--rc-moss-rgb), .55); color: var(--rc-mist); font-style: italic;` },
	{ sel: ["table"], css: `border-collapse: collapse; margin: .5em 0; font-size: .92em;` },
	{ sel: ["th", "td"], css: `border: 1px solid rgba(var(--rc-veil-rgb), .2); padding: .25em .7em;` },
	{ sel: ["th"], css: `background: var(--rc-pine); color: var(--rc-ink); font-weight: 500;` },
	{
		sel: ["img"],
		css: `max-width: 100%; height: auto; border-radius: 8px; margin: .6em 0 .3em; border: 1px solid rgba(var(--rc-veil-rgb), .16); box-shadow: 0 4px 18px rgba(0,0,0,.18); display: block;`,
	},
	{
		// cloze (hidden / revealed table cell): rain-blue pill with a dashed underline, distinct from the amber bold marker
		sel: [".cloze"],
		css: `font-weight: 600; color: var(--rc-rain); background: rgba(var(--rc-rain-rgb), .14); border-bottom: 2px dashed var(--rc-rain); border-radius: 4px; padding: 0 .3em;`,
	},
	{ sel: [".n2a-table-wrap"], css: `overflow-x: auto; margin: 2px 0;` },
	{ sel: [".n2a-table"], css: `width: 100%; margin: 0;` },
	{ sel: [".n2a-table td.key", ".n2a-table th.key"], css: `font-weight: 600;` },
];

/** The forest at night: only the palette and glow strengths change, all rules read the variables. */
const CABIN_NIGHT: Rule[] = [
	{
		sel: [ROOT],
		css:
			`--rc-room: #0f1b1e; --rc-pine: #15262a; --rc-bough: #213538; --rc-field: #0b1618;` +
			` --rc-ink: #e8dfca; --rc-mist: #94a8a4; --rc-fog: #61777a;` +
			` --rc-lamp: #e0a458; --rc-lamp-rgb: 224, 164, 88; --rc-moss: #94b585; --rc-moss-rgb: 148, 181, 133;` +
			` --rc-rain: #82aabd; --rc-rain-rgb: 130, 170, 189; --rc-ember-rgb: 207, 122, 94; --rc-veil-rgb: 148, 168, 164;` +
			` --rc-keys-white: #e8dfca; --rc-keys-black: #050b0d;` +
			` --rc-marker-rgb: 224, 164, 88; --rc-marker-a: .36; --rc-bold-ink: #ffefd0; --rc-glow: .5; --rc-fringe: .3; --rc-lampglow: .14;`,
	},
	{ sel: ["img"], css: `box-shadow: 0 4px 18px rgba(0,0,0,.45);` },
	{ sel: ["hr"], css: `opacity: .6;` },
];

const INDIGO_FONT = `@import url('https://fonts.googleapis.com/css2?family=Inter:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap');\n`;

const CABIN_FONT = `@import url("https://fonts.googleapis.com/css2?family=Spectral:ital,wght@0,300;0,400;0,500;0,600;1,300;1,400&family=IBM+Plex+Mono:wght@400;500&family=Caveat:wght@500&display=swap");\n`;

export type DesignId = "indigo" | "cabin";

export const DESIGNS: { id: DesignId; label: string; description: string }[] = [
	{ id: "indigo", label: "Indigo", description: "Dunkler Gradient-Header mit Breadcrumb-Chips, ▸-Aufzählungen, Indigo-Akzente." },
	{ id: "cabin", label: "Rainy Cabin", description: "Spectral-Serife, Lampen-Amber, Klaviertasten-Trenner, Textmarker-Hervorhebung für Fettes." },
];

const DEFS: Record<DesignId, { font: string; light: Rule[]; night: Rule[] }> = {
	indigo: { font: INDIGO_FONT, light: INDIGO_LIGHT, night: INDIGO_NIGHT },
	cabin: { font: CABIN_FONT, light: CABIN_LIGHT, night: CABIN_NIGHT },
};

const emit = (rules: Rule[], map: (sel: string) => string): string =>
	rules.map((r) => `${r.sel.map(map).join(", ")} { ${r.css} }`).join("\n");

/** CSS for the Anki note type. Night mode covers desktop (`.nightMode.card`) and mobile (`.night_mode .card`). */
export function buildAnkiCss(id: DesignId = "indigo"): string {
	const d = DEFS[id];
	const light = emit(d.light, (s) => (s === ROOT ? ".card" : s));
	const night = d.night
		.map((r) => {
			const sel = r.sel.map((s) => (s === ROOT ? ".nightMode.card, .night_mode .card" : `.nightMode ${s}, .night_mode ${s}`));
			return `${sel.join(", ")} { ${r.css} }`;
		})
		.join("\n");
	return `${d.font}\n${light}\n\n${night}\n`;
}

/** The same design scoped to `scope`, for previews (dark mode = Obsidian's `.theme-dark`). */
export function buildPreviewCss(id: DesignId = "indigo", scope = ".n2a-anki-preview"): string {
	const d = DEFS[id];
	const light = emit(d.light, (s) => (s === ROOT ? scope : `${scope} ${s}`));
	const night = emit(d.night, (s) => `.theme-dark ${s === ROOT ? scope : `${scope} ${s}`}`);
	return `${light}\n${night}\n${scope} { max-width: none; margin: 0; }\n`;
}

/** Template pair for the note type. */
export const FRONT_TEMPLATE = `{{Front}}`;
export const BACK_TEMPLATE =
	`{{FrontSide}}<hr><div class="card-body">{{Back}}</div>` + `{{#Source}}<div class="card-source">{{Source}}</div>{{/Source}}`;

/** Cloze note type for table rows: header always visible, the table cell is the cloze. */
export const TABLE_FRONT_TEMPLATE = `{{Header}}<div class="card-body">{{cloze:Text}}</div>`;
export const TABLE_BACK_TEMPLATE =
	`{{Header}}<hr><div class="card-body">{{cloze:Text}}</div>` + `{{#Source}}<div class="card-source">{{Source}}</div>{{/Source}}`;
