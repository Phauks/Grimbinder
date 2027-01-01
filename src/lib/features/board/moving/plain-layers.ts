/**
 * Draws a background of still colours, glows and pictures (`layersPlain`) on a plain canvas, the
 * same as the shaders in gl/layer-shader.ts and scenes/PictureLayer.svelte do.
 */
import type { Layer } from '#lib/core/backgrounds/layers.ts';

type Rgb = readonly [number, number, number];
const BLACK: Rgb = [0, 0, 0];
const rgb = (hex: string): Rgb => [
	parseInt(hex.slice(1, 3), 16),
	parseInt(hex.slice(3, 5), 16),
	parseInt(hex.slice(5, 7), 16)
];
const mix = (a: Rgb, b: Rgb, t: number): string =>
	`rgb(${a.map((v, i) => Math.min(255, v + (b[i] - v) * t).toFixed(2)).join(' ')})`;

function smoothstep(from: number, to: number, at: number): number {
	const t = Math.min(1, Math.max(0, (at - from) / (to - from)));
	return t * t * (3 - 2 * t);
}

/** Stops enough that a curve between two colours looks smooth. */
const STOPS = 24;
function curve(gradient: CanvasGradient, colourAt: (t: number) => string): CanvasGradient {
	for (let i = 0; i <= STOPS; i++) gradient.addColorStop(i / STOPS, colourAt(i / STOPS));
	return gradient;
}

/** How bright a glow is `r` of its sizes from its middle. */
const glowAt = (r: number, ring: boolean): number =>
	ring
		? smoothstep(1.15, 0.9, r) * smoothstep(0.5, 0.85, r) +
			Math.exp(-r * 1.4) * 0.18 * smoothstep(0.5, 0.9, r)
		: Math.exp(-r * r * 2.2);
/** How many of its sizes out a glow has faded to nothing. */
const GLOW_ENDS = 4;

/** Draws `layers` over the whole of `ctx`'s canvas; a picture not in `pictures` yet is left out. */
export function drawPlainLayers(
	ctx: CanvasRenderingContext2D,
	layers: readonly Layer[],
	pictures: ReadonlyMap<string, HTMLImageElement>
): void {
	const { width: w, height: h } = ctx.canvas;
	const m = Math.min(w, h);
	const fill = (style: CanvasGradient | CanvasPattern | string) => {
		ctx.fillStyle = style;
		ctx.fillRect(0, 0, w, h);
	};
	fill('#000');
	for (const { kind, params, picture } of layers) {
		const n = (id: string) => Number(params[id]);
		ctx.save();
		if (kind === 'colour') {
			const [top, bottom] = [rgb(String(params.top)), rgb(String(params.bottom))];
			const gradient = params.round
				? ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, m)
				: ctx.createLinearGradient(0, 0, 0, h);
			fill(curve(gradient, (t) => mix(top, bottom, smoothstep(0, 1, t))));
		} else if (kind === 'glow') {
			const [x, y] = [w / 2 + (n('x') / 2) * m, h / 2 - (n('y') / 2) * m];
			const colour = rgb(String(params.colour));
			const gradient = ctx.createRadialGradient(x, y, 0, x, y, n('size') * m * GLOW_ENDS);
			const bright = (t: number) => glowAt(t * GLOW_ENDS, params.ring === true) * n('strength');
			ctx.globalCompositeOperation = 'lighter';
			fill(curve(gradient, (t) => mix(BLACK, colour, bright(t))));
		} else if (kind === 'picture') {
			const image = picture ? pictures.get(picture) : undefined;
			if (image) drawPicture(ctx, image, params.repeat === true, n);
		}
		ctx.restore();
	}
}

function drawPicture(
	ctx: CanvasRenderingContext2D,
	image: HTMLImageElement,
	repeat: boolean,
	n: (id: string) => number
): void {
	const { width: w, height: h } = ctx.canvas;
	const m = Math.min(w, h);
	const shape = image.naturalWidth / image.naturalHeight;
	const [x, y] = [w / 2 + (n('x') / 2) * m, h / 2 - (n('y') / 2) * m];
	ctx.globalAlpha = n('strength');
	ctx.imageSmoothingQuality = 'high';
	if (!repeat) {
		const [across, up] = shape > 1 ? [1, 1 / shape] : [shape, 1];
		const [pw, ph] = [n('size') * m * across, n('size') * m * up];
		ctx.drawImage(image, x - pw / 2, y - ph / 2, pw, ph);
		return;
	}
	// One tile at its own size in whole pixels, so no seam shows between them.
	const tile = document.createElement('canvas');
	tile.width = Math.max(1, Math.round(n('size') * m));
	tile.height = Math.max(1, Math.round((n('size') * m) / shape));
	const small = tile.getContext('2d');
	if (!small) return;
	small.imageSmoothingQuality = 'high';
	small.drawImage(image, 0, 0, tile.width, tile.height);
	const pattern = ctx.createPattern(tile, 'repeat');
	if (!pattern) return;
	const [left, top] = [Math.round(x - tile.width / 2), Math.round(y - tile.height / 2)];
	ctx.translate(left, top);
	ctx.fillStyle = pattern;
	ctx.fillRect(-left, -top, w, h);
}
