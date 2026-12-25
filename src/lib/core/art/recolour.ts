/**
 * Recolours a picture's pixels in one colour, as printed character icons are: its darks become a
 * deep shade of the colour, its middle the colour itself, its lights a pale tint. The picture's
 * own darkest and lightest parts are stretched to the whole range first, so a flat or pale
 * picture keeps its detail. Transparency is left as it is.
 */
export type Rgb = readonly [number, number, number];

const luma = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function parseHex(hex: string): Rgb {
	const n = parseInt(hex.slice(1), 16);
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** `strength` 0 leaves the picture alone; 1 is the colour only. Changes `data` in place. */
export function recolour(data: Uint8ClampedArray, colour: Rgb, strength: number): void {
	const counts = new Uint32Array(256);
	let seen = 0;
	for (let i = 0; i < data.length; i += 4) {
		if (data[i + 3] < 128) continue;
		counts[Math.round(luma(data[i], data[i + 1], data[i + 2]))]++;
		seen++;
	}
	const at = (share: number) => {
		let sum = 0;
		for (let v = 0; v < 256; v++) if ((sum += counts[v]) >= seen * share) return v;
		return 255;
	};
	const low = at(0.02);
	const high = at(0.98);
	const half = at(0.5);
	// A picture of about one tone has no range to stretch: it takes the colour itself, and what
	// little shading it has (a new moon's craters) shows faintly around that.
	const flat = high - low < 24;
	// A picture that is mostly pale once stretched is deepened, so it doesn't wash out.
	const middle = Math.min(0.98, Math.max(0.02, (half - low) / (high - low || 1)));
	const bend = middle > 0.42 ? Math.log(0.42) / Math.log(middle) : 1;
	const dark = colour.map((c) => c * 0.3);
	const light = colour.map((c, i) => mix(c, [250, 244, 230][i], 0.66));
	for (let i = 0; i < data.length; i += 4) {
		if (data[i + 3] === 0) continue;
		const l = luma(data[i], data[i + 1], data[i + 2]);
		const share = flat ? 0.45 + (l - half) / 50 : (l - low) / (high - low);
		const t = Math.min(1, Math.max(0, share)) ** (flat ? 1 : bend);
		for (let c = 0; c < 3; c++) {
			const to =
				t < 0.45 ? mix(dark[c], colour[c], t / 0.45) : mix(colour[c], light[c], (t - 0.45) / 0.55);
			data[i + c] = mix(data[i + c], to, strength);
		}
	}
}
