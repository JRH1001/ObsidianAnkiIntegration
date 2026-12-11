import { beforeEach, describe, expect, it, vi } from "vitest";
import { installObsidianDom } from "./dom-polyfill";
import { DeckPicker } from "../src/ui/deckPicker";

installObsidianDom();

const DECKS = ["Default", "Uni", "Uni::Mathe", "Uni::Mathe::HM1", "Uni::Mathe::HM2", "Uni::E-Technik", "Uni::E-Technik::Zweipole", "Sprachen", "Sprachen::Spanisch", "Sprachen::Spanisch::Vokabeln"];

function setup(over: Partial<ConstructorParameters<typeof DeckPicker>[1]> = {}) {
	const host = document.createElement("div");
	document.body.replaceChildren(host);
	const onChange = vi.fn();
	const onConfirm = vi.fn();
	const picker = new DeckPicker(host, { decks: DECKS, recent: [], initial: null, onChange, onConfirm, ...over });
	const input = host.querySelector("input")!;
	const names = () => [...host.querySelectorAll(".n2a-dp-row .n2a-dp-name")].map((e) => e.textContent);
	const key = (k: string) => input.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
	const type = (v: string) => { input.value = v; input.dispatchEvent(new Event("input")); };
	const selectedText = () => host.querySelector(".n2a-dp-row.is-selected .n2a-dp-name")?.textContent ?? null;
	const target = () => host.querySelector(".n2a-dp-target")?.textContent;
	return { host, picker, input, names, key, type, selectedText, target, onChange, onConfirm };
}

describe("DeckPicker (DOM)", () => {
	beforeEach(() => {
		document.body.innerHTML = "";
	});

	it("starts collapsed and short, however many sub-decks exist", () => {
		const t = setup();
		expect(t.names()).toEqual(["Default", "Sprachen", "Uni"]);
	});

	it("opens straight at the remembered deck: ancestors expanded, row selected, breadcrumb shown", () => {
		const t = setup({ initial: "Uni::Mathe::HM2" });
		expect(t.names()).toContain("HM2");
		expect(t.names()).not.toContain("Vokabeln");
		expect(t.selectedText()?.startsWith("HM2")).toBe(true);
		expect(t.target()).toContain("Uni›Mathe›HM2");
		expect(t.picker.value()).toBe("Uni::Mathe::HM2");
	});

	it("search shows a flat result list with highlighted words; selecting reveals it in the tree", () => {
		const t = setup();
		t.type("span vok");
		expect(t.names()).toEqual(["Sprachen › Spanisch › Vokabeln", "Neues Deck span vok"]);
		expect(t.host.querySelectorAll(".n2a-dp-name mark")).toHaveLength(2);
		(t.host.querySelector(".n2a-dp-row:not(.n2a-dp-create)") as HTMLElement).click();
		expect(t.picker.value()).toBe("Sprachen::Spanisch::Vokabeln");
		expect(t.input.value).toBe(""); // query cleared …
		expect(t.names()).toContain("Vokabeln"); // … and the tree is expanded down to the pick
		expect(t.onChange).toHaveBeenLastCalledWith("Sprachen::Spanisch::Vokabeln");
	});

	it("keyboard: arrows select, Right/Left expand/collapse/parent, Enter confirms", () => {
		const t = setup();
		t.key("ArrowDown"); // first row
		expect(t.picker.value()).toBe("Default");
		t.key("ArrowDown"); t.key("ArrowDown");
		expect(t.picker.value()).toBe("Uni");
		t.key("ArrowRight"); // expand
		expect(t.names()).toContain("Mathe");
		t.key("ArrowRight"); // into first child
		expect(t.picker.value()).toBe("Uni::E-Technik");
		t.key("ArrowLeft"); // child has its own children but is collapsed -> parent
		expect(t.picker.value()).toBe("Uni");
		t.key("ArrowLeft"); // collapse
		expect(t.names()).not.toContain("Mathe");
		t.key("Enter");
		expect(t.onConfirm).toHaveBeenCalledTimes(1);
	});

	it("Escape clears the search first and does not bubble (so the modal stays open)", () => {
		const t = setup();
		t.type("mathe");
		const ev = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
		const spy = vi.fn();
		t.host.addEventListener("keydown", spy);
		t.input.dispatchEvent(ev);
		expect(t.input.value).toBe("");
		expect(ev.defaultPrevented).toBe(true);
		expect(spy).not.toHaveBeenCalled();
	});

	it("creates decks from the search box; the sub-deck offer stays stable while it is selected", () => {
		const t = setup({ initial: "Uni::Mathe" });
		t.type("Statistik");
		const create = [...t.host.querySelectorAll<HTMLElement>(".n2a-dp-create")];
		expect(create.map((c) => c.textContent)).toEqual(["Neues Deck Statistik", "Neues Unterdeck Statistik in Uni::Mathe"]);
		t.key("ArrowDown"); t.key("ArrowDown"); t.key("ArrowDown"); // walk to the last row (the sub-deck offer)
		expect(t.picker.value()).toBe("Uni::Mathe::Statistik");
		expect([...t.host.querySelectorAll(".n2a-dp-create")].map((c) => c.textContent)).toEqual(["Neues Deck Statistik", "Neues Unterdeck Statistik in Uni::Mathe"]); // not "…::Statistik::Statistik"
		create[1].click();
		expect(t.picker.value()).toBe("Uni::Mathe::Statistik");
		expect(t.target()).toContain("wird angelegt");
	});

	it("recent chips select with one click and are hidden while searching; stale ones are dropped", () => {
		const t = setup({ recent: ["Sprachen::Spanisch::Vokabeln", "Geloescht::Deck", "uni::mathe"] });
		const chips = [...t.host.querySelectorAll<HTMLElement>(".n2a-dp-chip")];
		expect(chips.map((c) => c.textContent)).toEqual(["Vokabeln", "Mathe"]);
		chips[0].click();
		expect(t.picker.value()).toBe("Sprachen::Spanisch::Vokabeln");
		expect(t.names()).toContain("Vokabeln");
		t.type("x");
		expect(t.host.querySelectorAll(".n2a-dp-chip")).toHaveLength(0);
	});

	it("expand-all / collapse-all keep the selected deck visible", () => {
		const t = setup({ initial: "Uni::Mathe::HM1" });
		const [expandAll, collapseAll] = [...t.host.querySelectorAll<HTMLElement>(".n2a-dp-tools button")];
		expandAll.click();
		expect(t.names()).toContain("Vokabeln");
		collapseAll.click();
		expect(t.names()).not.toContain("Vokabeln");
		expect(t.names().some((n) => n?.startsWith("HM1"))).toBe(true);
	});

	it("empty Anki / no match states are explained instead of blank", () => {
		const e = setup({ decks: [] });
		expect(e.host.textContent).toContain("noch kein Deck");
		e.type("Neu");
		expect(e.names()).toEqual(["Neues Deck Neu"]);
		const t = setup();
		t.type("qqq"); // nothing matches -> the only row is the offer to create it
		expect(t.names()).toEqual(["Neues Deck qqq"]);
		t.type("\u0001"); // matches nothing and is not a valid name either -> explicit empty state
		expect(t.host.textContent).toContain("Kein Deck gefunden");
	});

	it("double click confirms", () => {
		const t = setup();
		(t.host.querySelector(".n2a-dp-row") as HTMLElement).dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
		expect(t.onConfirm).toHaveBeenCalled();
	});
});
