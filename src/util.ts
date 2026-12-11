/** Small dependency-free helpers (safe to import in unit tests). */

function mix(len: number, at: (i: number) => number): string {
	let h1 = 0xdeadbeef;
	let h2 = 0x41c6ce57;
	for (let i = 0; i < len; i++) {
		const ch = at(i);
		h1 = Math.imul(h1 ^ ch, 2654435761);
		h2 = Math.imul(h2 ^ ch, 1597334677);
	}
	h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
	h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
	h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
	h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
	return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, "0");
}

/** Fast, deterministic, non-cryptographic 53-bit string hash (cyrb53). */
export function hashString(s: string): string {
	return mix(s.length, (i) => s.charCodeAt(i));
}

export function hashBytes(b: Uint8Array): string {
	return mix(b.length, (i) => b[i]);
}

export function escapeHtml(s: string): string {
	return s
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");
}

export function newUid(): string {
	const a = new Uint8Array(5);
	crypto.getRandomValues(a);
	return Array.from(a, (x) => x.toString(16).padStart(2, "0")).join("");
}

export function bytesToBase64(buf: ArrayBuffer): string {
	const bytes = new Uint8Array(buf);
	let bin = "";
	const CHUNK = 0x8000;
	for (let i = 0; i < bytes.length; i += CHUNK) {
		bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
	}
	return btoa(bin);
}

export function extOf(path: string): string {
	const m = /\.([A-Za-z0-9]+)$/.exec(path.split("#")[0]);
	return m ? m[1].toLowerCase() : "";
}

export const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "avif"]);
