/**
 * A picture of part of the page exactly as it is drawn (Trevor, 2026-10-26: Download image
 * "should take an actual copy of the game below and screenshot it", so a change to the board
 * shows in the picture with no extra work). The browser has no way to screenshot a page
 * without asking to share the screen, so the element is copied into an SVG and drawn on a
 * canvas (modern-screenshot, MIT), fonts and images included.
 *
 * Elements marked `data-screenshot="skip"` (the board's toolbar, History's strip, the
 * soundboard and timer) are left out: the picture is the board and its game info only
 * (Trevor, 2026-11-01). They are drawn see-through rather than removed, so the rest keeps its
 * place exactly as on screen.
 */

/** Sharp enough to print, whatever the screen. */
const MIN_SCALE = 2;

function skipped(node: Node): boolean {
	return node instanceof HTMLElement && node.dataset.screenshot === 'skip';
}

/** The page's own colour: the body is see-through over the theme's backdrop, so the page's. */
function pageBackground(): string {
	const body = getComputedStyle(document.body).backgroundColor;
	const clear = body === 'transparent' || /^rgba\(.*,\s*0\)$/.test(body);
	return clear ? getComputedStyle(document.documentElement).backgroundColor : body;
}

/** A part of the element, in CSS pixels from its top left corner. */
export interface Band {
	top: number;
	left: number;
	width: number;
	height: number;
}

export interface ScreenshotOptions {
	/** Pixels per CSS pixel; at least MIN_SCALE. */
	scale?: number;
	/** Exactly `scale`, whatever the screen: a printer asks for a picture of one size. */
	exact?: boolean;
	/** What shows through the element; the page's own background otherwise. */
	backgroundColor?: string;
	/** Only these parts of the element, one under the other (screenshotParts). */
	bands?: readonly Band[];
}

export async function screenshot(
	element: HTMLElement,
	type: 'image/png' | 'image/jpeg' = 'image/png',
	options: ScreenshotOptions = {}
): Promise<Blob> {
	// Loaded when asked, so the library stays out of the app's first download.
	const { domToCanvas } = await import('modern-screenshot');
	await document.fonts?.ready;
	const scale =
		options.exact && options.scale
			? options.scale
			: Math.max(MIN_SCALE, options.scale ?? 0, devicePixelRatio || 1);
	const drawn = await domToCanvas(element, {
		scale,
		// The page's own background, under a board that lets it show through.
		backgroundColor: options.backgroundColor ?? pageBackground(),
		// Opacity, not visibility: every copied node carries its own visibility.
		onCloneEachNode: (node) => {
			if (skipped(node)) (node as HTMLElement).style.opacity = '0';
		}
	});
	const canvas = options.bands?.length ? cut(drawn, options.bands, scale) : drawn;
	return new Promise((resolve, reject) =>
		canvas.toBlob(
			(blob) => (blob ? resolve(blob) : reject(new Error('could not draw the picture'))),
			type,
			0.85
		)
	);
}

/**
 * Waits for every picture in `element`, or for the one that takes the place of one that fails,
 * before a screenshot of something drawn off screen.
 */
export async function picturesLoaded(element: HTMLElement): Promise<void> {
	await Promise.all(
		[...element.querySelectorAll('img')].map(async (image) => {
			// Off screen, a picture that loads lazily never would.
			image.loading = 'eager';
			for (let tries = 0; tries < 2 && !image.complete; tries++) {
				await new Promise((resolve) => {
					image.addEventListener('load', resolve, { once: true });
					image.addEventListener('error', resolve, { once: true });
				});
			}
		})
	);
}

/**
 * A picture of `parts` (inside `element`), one under the other, each with its own top margin
 * all round: the board and its game info without the toolbar's row above, the reminder bank or
 * History's strip between them, or what is beside them.
 */
export function screenshotParts(
	element: HTMLElement,
	parts: readonly HTMLElement[],
	type?: 'image/png' | 'image/jpeg'
): Promise<Blob> {
	const from = element.getBoundingClientRect();
	return screenshot(element, type, {
		bands: parts.map((part) => {
			const margin = parseFloat(getComputedStyle(part).marginTop) || 0;
			const at = part.getBoundingClientRect();
			return {
				top: at.top - from.top - margin,
				left: at.left - from.left - margin,
				width: part.offsetWidth + 2 * margin,
				height: part.offsetHeight + 2 * margin
			};
		})
	});
}

/** The bands of the canvas, one under the other, each kept within it and at its own place. */
function cut(canvas: HTMLCanvasElement, bands: readonly Band[], scale: number): HTMLCanvasElement {
	const px = (length: number) => Math.round(length * scale);
	const left = Math.max(0, Math.min(...bands.map((band) => px(band.left))));
	const right = Math.min(canvas.width, Math.max(...bands.map((b) => px(b.left + b.width))));
	const strips = bands.map((band) => {
		const top = Math.max(0, px(band.top));
		return { top, height: Math.max(0, Math.min(canvas.height, px(band.top + band.height)) - top) };
	});
	const width = right - left;
	const height = strips.reduce((sum, strip) => sum + strip.height, 0);
	if (width <= 0 || height <= 0) return canvas;
	const out = document.createElement('canvas');
	out.width = width;
	out.height = height;
	const context = out.getContext('2d');
	let y = 0;
	for (const strip of strips) {
		if (strip.height > 0)
			context?.drawImage(canvas, left, strip.top, width, strip.height, 0, y, width, strip.height);
		y += strip.height;
	}
	return out;
}

/** A picture as a data: URL, to put inside a file such as a game recap. */
export function dataUrl(blob: Blob): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result));
		reader.onerror = () => reject(reader.error ?? new Error('could not read the image'));
		reader.readAsDataURL(blob);
	});
}
