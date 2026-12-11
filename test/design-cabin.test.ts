import { readFileSync } from "fs";
import { describe, expect, it } from "vitest";
import { BACK_TEMPLATE, buildAnkiCss, buildPreviewCss, DESIGNS, FRONT_TEMPLATE } from "../src/anki/design";
import { ensureTextModel, updateTextModelDesign } from "../src/anki/model";
import { FakeAnki } from "./fake-anki";

const THEME = readFileSync("test/fixtures-theme.css", "utf8");
const css = buildAnkiCss("cabin");

/** Value of a custom property inside the first `.theme-<mode> { … }` block of the real theme. */
const themeVar = (mode: "dark" | "light", name: string) => new RegExp(`\\.theme-${mode} \\{[^}]*${name}:\\s*([^;]+);`).exec(THEME)![1].trim();

/** Variables defined inside the ROOT blocks (light = `.card {`, night = `.nightMode.card, …{`). */
function defined(block: string): Set<string> {
	return new Set([...block.matchAll(/(--rc-[\w-]+)\s*:/g)].map((m) => m[1]));
}
const lightRoot = /\n\.card \{([^}]*)\}/.exec(css)![1];
const nightRoot = /\.nightMode\.card, \.night_mode \.card \{([^}]*)\}/.exec(css)![1];

describe("Rainy Cabin card design", () => {
	it("is offered next to Indigo, with the same card templates (switching is CSS-only)", () => {
		expect(DESIGNS.map((d) => d.id)).toEqual(["indigo", "cabin"]);
		expect(FRONT_TEMPLATE).toBe("{{Front}}");
		expect(BACK_TEMPLATE).toContain('<hr><div class="card-body">');
	});

	it("palette matches the theme file exactly, in both modes", () => {
		const check = (block: string, mode: "dark" | "light") => {
			for (const [mine, theirs] of [["--rc-room", "--rc-room"], ["--rc-pine", "--rc-pine"], ["--rc-ink", "--rc-ink"], ["--rc-mist", "--rc-mist"], ["--rc-lamp", "--rc-lamp"], ["--rc-moss", "--rc-moss"], ["--rc-rain", "--rc-rain"], ["--rc-field", "--rc-field"], ["--rc-lamp-rgb", "--rc-lamp-rgb"], ["--rc-keys-black", "--rc-keys-black"]]) {
				expect(block, `${mode} ${mine}`).toContain(`${mine}: ${themeVar(mode, theirs)};`);
			}
		};
		check(lightRoot, "light");
		check(nightRoot, "dark");
	});

	it("uses the theme's type system: Spectral text, Caveat hand lettering, IBM Plex Mono code", () => {
		expect(css).toContain("@import url(\"https://fonts.googleapis.com/css2?family=Spectral");
		expect(lightRoot).toContain("'Spectral'");
		expect(css).toMatch(/\.card-hint \{[^}]*Caveat/);
		expect(css).toMatch(/\.breadcrumb \.crumb \{[^}]*Caveat/);
		expect(css).toMatch(/code \{[^}]*IBM Plex Mono/);
	});

	it("bold text is a graphic marker-pen highlight (swipe + underline + glow), wrapping lines safely", () => {
		const rule = /\nb, strong \{([^}]*)\}/.exec(css)![1];
		expect(rule).toContain("linear-gradient(104deg"); // the swipe
		expect(rule).toMatch(/\) 50% 90% \/ 94% 2px no-repeat/); // the underline
		expect(rule).toContain("box-decoration-break: clone"); // survives line wraps
		expect(rule).toContain("-webkit-box-decoration-break: clone");
		expect(rule).toContain("text-shadow");
		expect(rule).toContain("var(--rc-bold-ink)");
		// night: brighter ink + stronger glow so the highlight stays legible on the dark room
		expect(nightRoot).toContain("--rc-bold-ink: #ffefd0");
		expect(nightRoot).toMatch(/--rc-glow: \.5/);
		expect(lightRoot).toMatch(/--rc-glow: 0/);
	});

	it("divider is the theme's piano-key strip, five black keys per octave", () => {
		const hr = /\nhr \{([^}]*)\}/.exec(css)![1];
		expect(hr).toContain("98px 62% repeat-x");
		expect(hr).toContain("repeating-linear-gradient(90deg, var(--rc-keys-white) 0 13px");
		expect((hr.match(/var\(--rc-keys-black\) \d+px \d+px/g) ?? []).length).toBe(5);
		expect(hr).toContain("mask-image");
	});

	it("every variable that is used is defined in light mode, and night only overrides known ones", () => {
		const used = new Set([...css.matchAll(/var\((--rc-[\w-]+)\)/g)].map((m) => m[1]));
		const light = defined(lightRoot);
		for (const v of used) expect(light.has(v), `${v} used but not defined`).toBe(true);
		for (const v of defined(nightRoot)) expect(light.has(v), `${v} overridden in night but not in light`).toBe(true);
		// the colours that make the dark room dark must all be overridden
		for (const v of ["--rc-room", "--rc-ink", "--rc-lamp", "--rc-lamp-rgb", "--rc-veil-rgb", "--rc-marker-rgb", "--rc-bold-ink"]) expect(defined(nightRoot).has(v), v).toBe(true);
	});

	it("night mode covers Anki desktop and mobile; braces balance", () => {
		expect(css).toContain(".nightMode.card, .night_mode .card {");
		expect(css).toContain(".nightMode img, .night_mode img {");
		expect((css.match(/\{/g) ?? []).length).toBe((css.match(/\}/g) ?? []).length);
	});

	it("preview CSS is scoped (also to a custom scope) and follows Obsidian's dark theme", () => {
		for (const scope of [".n2a-anki-preview", ".demo-cabin"]) {
			const p = buildPreviewCss("cabin", scope);
			const selectors = [...p.matchAll(/(^|\})\s*([^{}@]+)\{/g)].flatMap((m) => m[2].split(",").map((x) => x.trim())).filter(Boolean);
			expect(selectors.length).toBeGreaterThan(30);
			for (const s of selectors) expect(s, s).toContain(scope);
			expect(p).toContain(`.theme-dark ${scope} {`);
			expect(p).not.toContain("@import");
		}
	});
});

describe("switching designs in Anki", () => {
	it("new note types use the selected design; switching rewrites only CSS + templates", async () => {
		const fake = new FakeAnki();
		const anki = fake.client();
		await ensureTextModel(anki, "Obsidian Card", "cabin");
		const m = fake.models.get("Obsidian Card")!;
		expect(m.css).toBe(buildAnkiCss("cabin"));
		await updateTextModelDesign(anki, "Obsidian Card", "indigo");
		expect(m.css).toBe(buildAnkiCss("indigo"));
		await updateTextModelDesign(anki, "Obsidian Card", "cabin");
		expect(m.css).toBe(buildAnkiCss("cabin"));
		expect(m.fields).toEqual(["Front", "Back", "Source", "OKey"]);
	});
});
