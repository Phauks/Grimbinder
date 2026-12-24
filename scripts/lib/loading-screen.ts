/**
 * The loading screen in the page template (`src/app.html`): the logo, its moons playing the
 * opening's move and then the wait's, before any of the app's code is there. `npm run moons:sync`
 * writes it from the logo (`logo-art.ts`) and the moves (`moons/moves.ts`), between its two
 * marker comments; `loading-screen.test.ts` fails while it is out of date.
 *
 * Styles alone move it, so each move is written out as steps of the same poses the app draws.
 * The shadow is a disc in the page's own colour over a lit moon, as nothing is behind it here.
 */
import { APP_NAME, BRAND } from '../../src/lib/core/brand.ts';
import { LOGO_ART } from '../../src/lib/features/shell/logo-art.ts';
import {
	moonTransform,
	poseAt,
	shadowOffset,
	standing,
	type Moon
} from '../../src/lib/features/shell/moons/draw.ts';
import { moveAt, type MoonMove } from '../../src/lib/features/shell/moons/moves.ts';

/** How long the app has to open before the loading screen shows, in seconds. */
const WAIT = 0.4;
/** How many steps a move is written out in. */
const STEPS = 20;

const still = standing(false);
/** How far a moon's shadow is from where the crescent has it. */
const slide = (moon: Moon, pose: ReturnType<typeof poseAt>) =>
	`translateX(${(moon.shadow * (shadowOffset(pose) - shadowOffset(still))).toFixed(1)}px)`;

/** One move as keyframes: `transform` says how a pose is drawn. */
function keyframes(
	name: string,
	move: MoonMove,
	transform: (pose: ReturnType<typeof poseAt>) => string
): string {
	const values = Array.from({ length: STEPS + 1 }, (_, step) =>
		transform(poseAt(move, (move.ms * step) / STEPS, 0))
	);
	const steps = values.flatMap((value, step) =>
		// A stretch where nothing changes needs only its two ends.
		value === values[step - 1] && value === values[step + 1]
			? []
			: `${(step * 100) / STEPS}%{transform:${value}}`
	);
	return `@keyframes ${name}{${steps.join('')}}`;
}

/** The styles of the moons' moves. */
export function loadingStyles(): string {
	const [opens, waits] = [moveAt('appOpens'), moveAt('appStillLoading')];
	const rules: string[] = [];
	LOGO_ART.moons.forEach((moon, index) => {
		const parts = { moon: (pose: typeof still) => moonTransform(moon, pose) };
		const all = { ...parts, shadow: (pose: typeof still) => slide(moon, pose) };
		for (const [part, transform] of Object.entries(all)) {
			const animations: string[] = [];
			const add = (kind: string, move: MoonMove, start: number, rest: string) => {
				rules.push(keyframes(`${kind}-${part}-${index}`, move, transform));
				const delay = (start + (index * move.stagger) / 1000).toFixed(2);
				animations.push(`${kind}-${part}-${index} ${move.ms / 1000}s ${delay}s linear ${rest}`);
			};
			if (opens) add('opens', opens, WAIT, 'both');
			const after = WAIT + (opens ? (opens.ms + opens.stagger) / 1000 : 0);
			if (waits) add('waits', waits, after, 'infinite');
			if (animations.length)
				rules.push(`#boot-${part}-${index}{animation:${animations.join(',')}}`);
		}
	});
	return rules.join('\n');
}

/** The logo's shapes. A name the logo doesn't say leaves the moons alone. */
export function loadingLogo(): string {
	const { moons, moonsY: y, moonRadius: r, shadowRadius: s, moonsBox: box } = LOGO_ART;
	const named = BRAND.logoSays === APP_NAME;
	const view = named
		? `0 0 ${LOGO_ART.width} ${LOGO_ART.height}`
		: `${box.left} ${box.top} ${box.width} ${box.height}`;
	const clip = `y="-20" width="${LOGO_ART.width}" height="${LOGO_ART.wordFoot + 20}"`;
	const drawn = moons.map((moon, index) => {
		const shadowX = moon.x + moon.shadow * LOGO_ART.shadowOffset;
		return [
			`<clipPath id="boot-disc-${index}"><circle cx="${moon.x}" cy="${y}" r="${r + 0.5}" /></clipPath>`,
			`<g id="boot-moon-${index}"><circle cx="${moon.x}" cy="${y}" r="${r}" />`,
			`<g clip-path="url(#boot-disc-${index})"><circle id="boot-shadow-${index}" class="shadow" cx="${shadowX}" cy="${y}" r="${s}" /></g></g>`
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
