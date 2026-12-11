import { describe, expect, it } from "vitest";
import { cardCount, fmt, parseOcclusion, toOcclusion } from "../src/anki/io";

describe("image occlusion serialisation", () => {
	it("matches Anki's number format (no leading zero, trimmed, clamped)", () => {
		expect(fmt(0.3495)).toBe(".3495");
		expect(fmt(0.5)).toBe(".5");
		expect(fmt(0)).toBe("0");
		expect(fmt(1)).toBe("1");
		expect(fmt(-0.2)).toBe("0");
		expect(fmt(1.7)).toBe("1");
		expect(fmt(0.123456)).toBe(".1235");
	});
	it("produces the exact native cloze syntax (verified against real Anki decks)", () => {
		const s = toOcclusion([{ x: 0.1596, y: 0.4035, w: 0.2421, h: 0.0588, group: 1 }], true);
		expect(s).toBe("{{c1::image-occlusion:rect:left=.1596:top=.4035:width=.2421:height=.0588:oi=1}}");
		expect(toOcclusion([{ x: 0.1, y: 0.2, w: 0.3, h: 0.4, group: 2 }], false)).toBe(
			"{{c2::image-occlusion:rect:left=.1:top=.2:width=.3:height=.4}}"
		);
	});
	it("round-trips and counts cards by distinct cloze number", () => {
		const rects = [
			{ x: 0.1, y: 0.1, w: 0.2, h: 0.2, group: 1 },
			{ x: 0.5, y: 0.5, w: 0.1, h: 0.1, group: 1 },
			{ x: 0.7, y: 0.2, w: 0.1, h: 0.3, group: 2 },
		];
		const back = parseOcclusion(toOcclusion(rects, true));
		expect(back.hideAll).toBe(true);
		expect(back.rects).toEqual(rects);
		expect(cardCount(rects)).toBe(2);
	});
});
