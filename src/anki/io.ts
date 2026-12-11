/**
 * Serialisation of Anki's native Image Occlusion cloze syntax (Anki >= 23.10):
 *   {{c1::image-occlusion:rect:left=.1:top=.2:width=.3:height=.4:oi=1}}
 * Coordinates are fractions of the image size; "oi=1" = "hide all, guess one".
 */
import type { Rect } from "../types";

/** Same number format as Anki: max 4 decimals, no trailing zeros, no leading "0". */
export function fmt(n: number): string {
	const c = Math.min(1, Math.max(0, n));
	let s = c.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
	if (s.startsWith("0.")) s = s.slice(1);
	return s === "" ? "0" : s;
}

export function toOcclusion(rects: Rect[], hideAll: boolean): string {
	return [...rects]
		.sort((a, b) => a.group - b.group)
		.map(
			(r) =>
				`{{c${r.group}::image-occlusion:rect:left=${fmt(r.x)}:top=${fmt(r.y)}:width=${fmt(r.w)}:height=${fmt(r.h)}${hideAll ? ":oi=1" : ""}}}`
		)
		.join("");
}

export function parseOcclusion(s: string): { rects: Rect[]; hideAll: boolean } {
	const rects: Rect[] = [];
	let hideAll = false;
	for (const m of s.matchAll(/\{\{c(\d+)::image-occlusion:rect:([^}]*)\}\}/g)) {
		const kv: Record<string, string> = {};
		for (const part of m[2].split(":")) {
			const [k, v] = part.split("=");
			kv[k] = v;
		}
		if (kv.oi === "1") hideAll = true;
		rects.push({
			group: Number(m[1]),
			x: parseFloat(kv.left),
			y: parseFloat(kv.top),
			w: parseFloat(kv.width),
			h: parseFloat(kv.height),
		});
	}
	return { rects, hideAll };
}

/** Number of cards an occlusion set generates (= distinct cloze numbers). */
export function cardCount(rects: Rect[]): number {
	return new Set(rects.map((r) => r.group)).size;
}
