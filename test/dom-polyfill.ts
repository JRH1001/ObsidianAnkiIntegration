/** Minimal re-implementation of the Obsidian DOM helpers used by the UI (for jsdom tests). */
type Opts = string | { cls?: string | string[]; text?: string; attr?: Record<string, string>; type?: string; value?: string; title?: string };

function apply(el: HTMLElement, o?: Opts) {
	if (!o) return;
	if (typeof o === "string") return void (el.className = o);
	if (o.cls) el.className = Array.isArray(o.cls) ? o.cls.join(" ") : o.cls;
	if (o.text !== undefined) el.textContent = o.text;
	if (o.type) el.setAttribute("type", o.type);
	if (o.value !== undefined) (el as HTMLInputElement).value = o.value;
	if (o.title) el.title = o.title;
	for (const [k, v] of Object.entries(o.attr ?? {})) el.setAttribute(k, v);
}

export function installObsidianDom() {
	const P = HTMLElement.prototype as any;
	P.createEl = function (tag: string, o?: Opts) { const e = document.createElement(tag); apply(e, o); this.appendChild(e); return e; };
	P.createDiv = function (o?: Opts) { return this.createEl("div", o); };
	P.createSpan = function (o?: Opts) { return this.createEl("span", o); };
	P.empty = function () { this.replaceChildren(); };
	P.setText = function (t: string) { this.textContent = t; };
	P.appendText = function (t: string) { this.appendChild(document.createTextNode(t)); };
	P.addClass = function (...c: string[]) { this.classList.add(...c); };
	P.removeClass = function (...c: string[]) { this.classList.remove(...c); };
	P.toggleClass = function (c: string, on: boolean) { this.classList.toggle(c, on); };
	P.setCssStyles = function (s: Record<string, string>) { Object.assign(this.style, s); };
	P.scrollIntoView = function () {};
}
