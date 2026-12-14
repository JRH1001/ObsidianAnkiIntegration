import { describe, expect, it } from "vitest";
import { buildAnkiCss, buildPreviewCss, BACK_TEMPLATE, FRONT_TEMPLATE } from "../src/anki/design";
import { composeFront } from "../src/cards/build";
import { ensureTextModel, updateTextModelDesign } from "../src/anki/model";
import { FakeAnki } from "./fake-anki";

describe("card design (from the reference exporter)", () => {
	it("front = gradient header with breadcrumb chips, title and hint", () => {
		expect(composeFront(["Circuits", "Types"], "Active", ["a", "b"])).toBe(
			'<div class="card-header"><div class="breadcrumb">' +
				'<span class="crumb">Circuits</span><span class="sep">›</span>' +
				'<span class="crumb">Types</span><span class="sep">›</span></div>' +
				'<div class="card-title">Active</div><div class="card-hint">(a, b)</div></div>'
		);
		expect(composeFront([], "T", [])).toBe('<div class="card-header"><div class="card-title">T</div></div>'); // no empty breadcrumb
		expect(composeFront(["A<b>"], "T", [])).toContain("A&lt;b&gt;");
	});

	it("templates: FrontSide + rule + card-body, optional source footer", () => {
		expect(FRONT_TEMPLATE).toBe("{{Front}}");
		expect(BACK_TEMPLATE).toContain('{{FrontSide}}<hr><div class="card-body">{{Back}}</div>');
		expect(BACK_TEMPLATE).toContain("{{#Source}}");
	});

	it("CSS carries the reference palette, the ▸ bullets and a night mode for desktop AND mobile", () => {
		const css = buildAnkiCss();
		for (const needle of ["#1a1a2e", "#3730a3", "#5e72e4, #a78bfa, #38bdf8", 'content: "▸"', ".card-header::after", ".breadcrumb .crumb"]) expect(css).toContain(needle);
		expect(css).toContain(".nightMode.card, .night_mode .card { background: #0d1117");
		expect(css).toContain(".nightMode .card-body, .night_mode .card-body { background: #161b22");
		expect((css.match(/\{/g) ?? []).length).toBe((css.match(/\}/g) ?? []).length);
	});

	it("preview CSS is fully scoped (never leaks into Obsidian) and follows Obsidian's dark theme", () => {
		const css = buildPreviewCss();
		const selectors = [...css.matchAll(/(^|\})\s*([^{}@]+)\{/g)].flatMap((m) => m[2].split(",").map((x) => x.trim())).filter(Boolean);
		expect(selectors.length).toBeGreaterThan(40);
		for (const s of selectors) expect(s, s).toMatch(/\.n2a-anki-preview/);
		expect(css).toContain(".theme-dark .n2a-anki-preview { background: #0d1117");
		expect(css).not.toContain("@import");
	});

	it("new note type gets design + templates; an existing one can be upgraded in place", async () => {
		const fake = new FakeAnki();
		const anki = fake.client();
		await ensureTextModel(anki, "Obsidian Card");
		const m = fake.models.get("Obsidian Card")!;
		expect(m.css).toContain(".card-header");
		expect(m.templates["Card 1"].Back).toBe(BACK_TEMPLATE);

		m.css = "old"; m.templates["Card 1"] = { Front: "{{Front}}", Back: "old" }; // simulate v1 install
		await updateTextModelDesign(anki, "Obsidian Card");
		expect(m.css).toBe(buildAnkiCss());
		expect(m.templates["Card 1"]).toEqual({ Front: FRONT_TEMPLATE, Back: BACK_TEMPLATE });
		await expect(updateTextModelDesign(anki, "Nope")).rejects.toThrow(/does not exist/);
	});
});
