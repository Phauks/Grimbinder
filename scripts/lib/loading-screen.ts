/**
 * The loading screen in the page template (`src/app.html`): the logo, its moons playing the
 * opening's move and then the wait's, before any of the app's code is there. `npm run moons:sync`
 * writes it from the logo (`logo-art.ts`) and the moves (`moons/moves.ts`), between its two
 * marker comments, with the swing of the couldn't-start screen's moons; `loading-screen.test.ts` fails while it is out of date.
 *
 * Styles alone move it, so each move is written out as steps of the same poses the app draws.
 * A style can stretch a shape but not redraw one, so a moon here is a dark disc, its lit half
 * (turned over at new and full moon) and two ellipses: a dark one that takes from the half while
 * the moon is a crescent, and a lit one that adds to it past the quarters.
 */
import { APP_NAME, BRAND } from '../../src/lib/core/brand.ts';
import { LOGO_ART } from '../../src/lib/core/logo/logo-art.ts';
import { lightOn } from '../../src/lib/core/logo/moon-light.ts';
import {
	moonTransform,
	poseAt,
	standing,
	type Pose
} from '../../src/lib/features/shell/moons/draw.ts';
import { moveAt, type MoonMove } from '../../src/lib/features/shell/moons/moves.ts';

/** How long the app has to open before the loading screen shows, in seconds. */
const WAIT = 0.4;
/** How many steps a move is written out in. */
const STEPS = 20;

/** The three shapes that make a moon's light, and how wide each is drawn at a phase. */
const LIGHT = {
	half: (phase: number) => (lightOn(phase).waxing ? 1 : -1),
	dark: (phase: number) => Math.max(0, lightOn(phase).bulge),
	lit: (phase: number) => Math.max(0, -lightOn(phase).bulge)
};
const widthOf = (shape: keyof typeof LIGHT, phase: number) =>
	Number(LIGHT[shape](phase).toFixed(3));

/** Both sides of each moment in a move when something about the light changes over. */
function changes(
	move: MoonMove,
	index: number,
	is: (light: ReturnType<typeof lightOn>) => boolean
): number[] {
	const parts = Array.from({ length: 2001 }, (_, step) => step / 2000);
	const now = parts.map((part) => is(lightOn(phaseAt(move, part, index))));
	return parts.flatMap((part, step) =>
		step > 0 && now[step] !== now[step - 1] ? [parts[step - 1], part] : []
	);
}

/** New and full moon, where the lit half turns over at once. */
const turnovers = (move: MoonMove, index: number) => changes(move, index, (light) => light.waxing);

/**
 * The even steps, and each half moon: there one ellipse goes and the other comes. Without a step
 * at that moment both show at once for a while, as a thin line down the middle of the moon.
 */
const ellipseSteps = (move: MoonMove, index: number, even: number[]) =>
	[...new Set([...even, ...changes(move, index, (light) => light.bulge > 0)])].sort(
		(a, b) => a - b
	);

/** How moon `index` stands a part of the way through its own move, whatever its stagger. */
const poseIn = (move: MoonMove, part: number, index: number): Pose =>
	poseAt({ ...move, stagger: 0 }, move.ms * part, index);
const phaseAt = (move: MoonMove, part: number, index: number) => poseIn(move, part, index).phase;

/** One move as keyframes, or nothing when it leaves this shape as it is. */
function keyframes(
	name: string,
	parts: number[],
	transform: (part: number) => string
): string | undefined {
	const values = parts.map(transform);
	if (values.every((value) => value === 'none')) return undefined;
	const steps = values.flatMap((value, step) =>
		// A stretch where nothing changes needs only its two ends.
		value === values[step - 1] && value === values[step + 1]
			? []
			: `${Number((parts[step] * 100).toFixed(2))}%{transform:${value}}`
	);
	return `@keyframes ${name}{${steps.join('')}}`;
}

/** The styles of the moons' moves. */
export function loadingStyles(): string {
	const [opens, waits] = [moveAt('appOpens'), moveAt('appStillLoading')];
	const after = WAIT + (opens ? (opens.ms + opens.stagger) / 1000 : 0);
	const even = Array.from({ length: STEPS + 1 }, (_, step) => step / STEPS);
	const rules: string[] = [];
	LOGO_ART.moons.forEach((moon, index) => {
		const ellipse = (move: MoonMove) => ellipseSteps(move, index, even);
		const partsOf = {
			moon: () => even,
			half: (move: MoonMove) => [0, ...turnovers(move, index), 1],
			dark: ellipse,
			lit: ellipse
		};
		for (const shape of ['moon', 'half', 'dark', 'lit'] as const) {
			const animations: string[] = [];
			const add = (kind: string, move: MoonMove, start: number, rest: string) => {
				const name = `${kind}-${shape}-${index}`;
				const written = keyframes(name, partsOf[shape](move), (part) =>
					shape === 'moon'
						? moonTransform(moon, poseIn(move, part, index))
						: `scaleX(${widthOf(shape, phaseAt(move, part, index))})`
				);
				if (!written) return;
				rules.push(written);
				const delay = (start + (index * move.stagger) / 1000).toFixed(2);
				animations.push(`${name} ${move.ms / 1000}s ${delay}s linear ${rest}`);
			};
			if (opens) add('opens', opens, WAIT, 'both');
			if (waits) add('waits', waits, after, 'infinite');
			if (animations.length)
				rules.push(`#boot-${shape}-${index}{animation:${animations.join(',')}}`);
		}
	});
	return [...rules, ...errorStyles()].join('\n');
}

/**
 * The one swing of the couldn't-start screen's copy of the logo (static/boot-failure.js), which
 * names its moons `swing-moon-0` and `-1`. It only moves the moons, never turns their phases.
 */
function errorStyles(): string[] {
	const move = moveAt('errorOpens');
	if (!move) return [];
	const even = Array.from({ length: STEPS + 1 }, (_, step) => step / STEPS);
	return LOGO_ART.moons.flatMap((moon, index) => {
		const name = `swings-moon-${index}`;
		const written = keyframes(name, even, (part) => moonTransform(moon, poseIn(move, part, index)));
		if (!written) return [];
		const delay = ((index * move.stagger) / 1000).toFixed(2);
		return [
			written,
			`.swing-moon-${index}{animation:${name} ${move.ms / 1000}s ${delay}s linear both}`
		];
	});
}

/** The logo's shapes. A name the logo doesn't say leaves the moons alone. */
export function loadingLogo(): string {
	const { moons, moonsY: y, moonRadius: r, moonsBox: box } = LOGO_ART;
	const named = BRAND.logoSays === APP_NAME;
	const view = named
		? `0 0 ${LOGO_ART.width} ${LOGO_ART.height}`
		: `${box.left} ${box.top} ${box.width} ${box.height}`;
	const clip = `y="-20" width="${LOGO_ART.width}" height="${LOGO_ART.wordFoot + 20}"`;
	const drawn = moons.map((moon, index) => {
		const { phase } = standing(false, moon);
		const wide = (shape: keyof typeof LIGHT) =>
			`id="boot-${shape}-${index}" transform="scale(${widthOf(shape, phase)} 1)"`;
		return [
			`<g id="boot-moon-${index}"><g transform="translate(${moon.x} ${y})">`,
			`<circle class="dark" r="${r}" /><path ${wide('half')} d="M0 ${-r}A${r} ${r} 0 0 1 0 ${r}Z" />`,
			// A hair larger, so no light shows round a new moon.
			`<circle ${wide('dark')} class="dark" r="${r + 0.4}" /><circle ${wide('lit')} r="${r}" />`,
			'</g></g>'
		].join('');
	});
	return [
		`<svg viewBox="${view}" aria-hidden="true">`,
		`<svg ${clip} viewBox="0 -20 ${LOGO_ART.width} ${LOGO_ART.wordFoot + 20}">${drawn.join('')}</svg>`,
		named ? `<path d="${LOGO_ART.letters}" />` : '',
		'</svg>'
	].join('');
}

/** `html` with both parts of the loading screen written afresh. Throws when a marker is gone. */
export function withLoadingScreen(html: string): string {
	const put = (text: string, open: string, close: string, inside: string) => {
		const [from, to] = [text.indexOf(open), text.indexOf(close)];
		if (from < 0 || to < from) throw new Error(`src/app.html: no ${open} ... ${close}`);
		return `${text.slice(0, from + open.length)}\n${inside}\n${text.slice(to)}`;
	};
	const styled = put(html, '/* moons:sync */', '/* moons:end */', loadingStyles());
	return put(styled, '<!-- moons:sync -->', '<!-- moons:end -->', loadingLogo());
}
