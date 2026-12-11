import { finishRenderMath, renderMath, sanitizeHTMLToDom } from "obsidian";

/**
 * Renders Anki field HTML into a DOM element for previews: sanitised HTML,
 * LaTeX (\( \) and \[ \]) typeset with Obsidian's own MathJax, and image
 * file names mapped to vault resource URLs.
 */
export function renderAnkiHtml(el: HTMLElement, html: string, imgSrc: (fileName: string) => string | null): void {
	el.empty();
	const withMath = html.replace(/\\\[([\s\S]*?)\\\]|\\\(([\s\S]*?)\\\)/g, (_m, d?: string, i?: string) => {
		const latex = (d ?? i ?? "").replace(/"/g, "&quot;");
		return `<span class="n2a-math" data-display="${d !== undefined ? 1 : 0}" data-latex="${latex}"></span>`;
	});
	el.appendChild(sanitizeHTMLToDom(withMath));
	el.querySelectorAll("span.n2a-math").forEach((s) => {
		const latex = s.getAttribute("data-latex");
		if (latex === null) return;
		s.appendChild(renderMath(latex, s.getAttribute("data-display") === "1"));
	});
	el.querySelectorAll("img").forEach((img) => {
		const f = img.getAttribute("src");
		const r = f ? imgSrc(f) : null;
		if (r) img.setAttribute("src", r);
	});
	void finishRenderMath();
}
