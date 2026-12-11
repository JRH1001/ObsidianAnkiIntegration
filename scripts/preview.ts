// Renders real cards from the fixture notes in every card design (light + night) into one HTML file.
import { mkdirSync, readFileSync, writeFileSync } from "fs";
import { splitNote } from "../src/parser/note";
import { buildTextCards } from "../src/cards/build";
import { BACK_TEMPLATE, buildPreviewCss, DESIGNS } from "../src/anki/design";

const pick: [string, string[]][] = [
	["Zweipole", ["Definition", "Aktiv", "Statischer Widerstand", "Ohmisches Gesetz"]],
	["Summen", ["Allgemeine Definition", "Teleskopsumme", "Doppelsummen"]],
	["Groessen", ["Physikalische Größen", "Dimension"]],
	["Differenziation", ["Differenzierbarkeit"]],
];
const opts = { includeNoteTitle: true, stripTrailingColon: true, boldHints: true, maxHints: 6, parentOverview: true };
const back = (b: string) => BACK_TEMPLATE.replace("{{FrontSide}}", "").replace("{{Back}}", b).replace(/\{\{#Source\}\}.*\{\{\/Source\}\}/, "");

const cards: string[] = [];
const tbl = buildTextCards(splitNote(readFileSync("test/samples/Tabellen.md", "utf8")), { media: () => null, tables: { mode: "rows", reverse: true } }, { ...opts, noteTitle: "Tabellen" }).tableCards;
const pickTbl = [tbl.find((c) => c.title === "Spannung")!, tbl.find((c) => c.title === "Injektiv")!];
/** Simulates one Anki cloze card: active cloze hidden as [...] (question) or highlighted (answer). */
const cloze = (html: string, active: number, answer: boolean) =>
	html.replace(/\{\{c(\d+)::([\s\S]*?)\}\}/g, (_m, n, c) => (Number(n) === active ? `<span class="cloze">${answer ? c : "[...]"}</span>` : c));
for (const [note, titles] of pick) {
	const { cards: cs } = buildTextCards(splitNote(readFileSync(`test/fixtures/${note}.md`, "utf8")), { media: () => null }, { ...opts, noteTitle: note === "Groessen" ? "Größen" : note });
	for (const t of titles) {
		const c = cs.find((x) => x.title === t);
		if (!c) throw new Error("missing " + t);
		cards.push(c.frontHtml + back(c.backHtml));
	}
}

let css = "";
let body = "";
for (const d of DESIGNS) {
	css += buildPreviewCss(d.id, `.d-${d.id}`) + "\n";
	body += `<h2>${d.label} <small>${d.description}</small></h2>\n`;
	body += `<div class="head"><span>light</span><span>night mode</span></div>\n`;
	for (const html of cards) {
		body += `<div class="pair"><div class="d-${d.id}">${html}</div><div class="theme-dark"><div class="d-${d.id}">${html}</div></div></div>\n`;
	}
}
let tblHtml = "";
for (const d of DESIGNS) {
	tblHtml += `<h2>${d.label} – table cards <small>one row = one cloze note, exactly one cell hidden per card</small></h2>\n`;
	tblHtml += `<div class="head"><span>Question</span><span>Answer</span></div>\n`;
	for (const c of pickTbl) {
		for (const active of [1, c.clozeCount]) {
			const q = c.headerHtml + `<div class="card-body">${cloze(c.textHtml, active, false)}</div>`;
			const a = c.headerHtml + `<hr><div class="card-body">${cloze(c.textHtml, active, true)}</div>`;
			for (const mode of ["", "theme-dark"]) {
				tblHtml += `<div class="pair"><div class="${mode}"><div class="d-${d.id}">${q}</div></div><div class="${mode}"><div class="d-${d.id}">${a}</div></div></div>\n`;
			}
		}
	}
}
const fonts = `@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Spectral:ital,wght@0,300;0,400;0,500;0,600;1,300;1,400&family=IBM+Plex+Mono:wght@400;500&family=Caveat:wght@500&display=swap");`;
const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Card preview</title>
<script>window.MathJax={tex:{inlineMath:[['\\\\(','\\\\)']],displayMath:[['\\\\[','\\\\]']]}}</script>
<script async src="https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-chtml.js"></script>
<style>
${fonts}
body{margin:0;padding:24px 32px 48px;background:#d9dbe4;font-family:system-ui,sans-serif;color:#333}
h2{font-size:18px;margin:36px 0 6px} h2 small{font-weight:400;font-size:13px;color:#666;margin-left:8px}
.head{display:grid;grid-template-columns:1fr 1fr;gap:24px;font-size:12px;color:#777;margin:0 0 6px 2px}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-bottom:22px;align-items:start}
.pair>div>div{box-sizing:border-box;width:100%}
${css}
</style></head><body><h1 style="font-size:15px;margin:0">Card preview – answer sides (front + body) in both designs</h1>
${body}${tblHtml}</body></html>`;
mkdirSync("docs", { recursive: true });
writeFileSync("docs/card-preview.html", page);
console.log("ok", page.length, "cards per design:", cards.length);
