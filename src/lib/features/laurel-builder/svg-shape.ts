/**
 * The outlines in an SVG file as one shape for a laurel (M245). The file is read as data and never
 * put on the page: only the numbers of its outlines are kept, so nothing else in it can run or load.
 */
import { shapeOfOutlines, type Matrix, type Outline } from '#lib/core/frames/drawn-shape.ts';
import { parsePath, type Path } from '#lib/core/frames/path.ts';

/** Most SVG files of one icon are a few KB. */
const MAX_FILE = 200_000;
/** What isn't drawn where it stands. */
const NOT_DRAWN = 'defs, symbol, clipPath, mask, pattern, marker';

const number = (el: Element, name: string) => Number.parseFloat(el.getAttribute(name) ?? '') || 0;

function outline(el: Element): string | undefined {
	switch (el.localName) {
		case 'path':
			return el.getAttribute('d') ?? undefined;
		case 'polygon':
		case 'polyline':
			return `M${el.getAttribute('points') ?? ''}Z`;
		case 'rect': {
			const [x, y] = [number(el, 'x'), number(el, 'y')];
			return `M${x} ${y}h${number(el, 'width')}v${number(el, 'height')}h${-number(el, 'width')}Z`;
		}
		case 'circle':
		case 'ellipse': {
			const round = el.localName === 'circle';
			const [rx, ry] = [number(el, round ? 'r' : 'rx'), number(el, round ? 'r' : 'ry')];
			return `M${number(el, 'cx') - rx} ${number(el, 'cy')}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
		}
		default:
			return undefined;
	}
}

/** Where every transform round an element puts it. */
function placed(el: Element): Matrix | undefined {
	let all: DOMMatrix | undefined;
	for (let at: Element | null = el; at; at = at.parentElement) {
		const own = (at as SVGGraphicsElement).transform?.baseVal?.consolidate()?.matrix;
		if (own) all = DOMMatrix.fromMatrix(own).multiply(all);
	}
	return all && [all.a, all.b, all.c, all.d, all.e, all.f];
}

/** Whether an outline is the plain square many icons have behind them, which would hide the rest. */
function backdrop({ d, matrix }: Outline, svg: Element): boolean {
	const [, , width, height] = (svg.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number);
	const path = matrix ? undefined : parsePath(d);
	if (!path || path.length > 6 || path.some(({ cmd }) => cmd === 'C')) return false;
	const reach = (from: 0 | 1) => {
		const all = path.flatMap(({ at }) => at.filter((_, i) => i % 2 === from));
		return Math.max(...all) - Math.min(...all);
	};
	return reach(0) >= width && reach(1) >= height;
}

export function shapeOfSvg(text: string): Path | undefined {
	if (text.length > MAX_FILE) return undefined;
	const svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
	if (svg.localName !== 'svg') return undefined;
	const outlines = [...svg.querySelectorAll('*')].flatMap((el): Outline[] => {
		const d = el.closest(NOT_DRAWN) || el.getAttribute('fill') === 'none' ? undefined : outline(el);
		return d ? [{ d, matrix: placed(el) }] : [];
	});
	const drawn = outlines.filter((each) => !backdrop(each, svg));
	return shapeOfOutlines(drawn.length ? drawn : outlines);
}
