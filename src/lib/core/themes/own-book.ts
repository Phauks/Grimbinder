/**
 * A look of the book in colours of a person's own (Trevor, 2027-01-01, picked "Looks plus your
 * own colours"): eight they set, the rest worked out from those so words, edges and ribbons stay
 * readable on any cover. What a colour has no part in stays as the look has it.
 */
import type { BookParts, OwnBookColors } from './book-looks.ts';
import { contrastRatio } from './contrast.ts';
import { TEAM_TEXT } from './team-colors.ts';
import { firstReadable, mix, shades } from './theme-colors.ts';

const WHITE = '#ffffff';
const BLACK = '#000000';
const TEXT = 4.5;
const EDGE = 3;

/** `from` taken towards `to`, by the first of `parts` that still reads on every ground. */
const nearest = (from: string, to: string, parts: number[], grounds: string[]) =>
	firstReadable(
		parts.map((part) => mix(from, to, part)),
		grounds,
		TEXT
	);

/** The covering, flat and grained, and every word and line on it. */
function covered(parts: BookParts, coverIsOwn: boolean): Partial<BookParts> {
	const { cover, line } = parts;
	const letter = coverIsOwn
		? firstReadable([parts.letter, WHITE, parts.ink, BLACK], [cover], TEXT)
		: parts.letter;
	// Away from the lettering, so what is flat always reads at least as well as the cover.
	const away = contrastRatio(letter, WHITE) < contrastRatio(letter, BLACK) ? BLACK : WHITE;
	const flat = coverIsOwn
		? {
				key: mix(cover, away, 0.35),
				keyOn: mix(cover, away, 0.08),
				foot: mix(cover, away, 0.18),
				field: mix(cover, away, 0.6)
			}
		: { key: parts.key, keyOn: parts.keyOn, foot: parts.foot, field: parts.field };
	const grounds = [cover, flat.key, flat.keyOn, flat.foot, flat.field];
	// The main press is the line's colour, lit away from the words on it.
	const onBrass = firstReadable([flat.field, letter, BLACK, WHITE], [line], TEXT);
	const lightWords = contrastRatio(onBrass, BLACK) > contrastRatio(onBrass, WHITE);
	const brass = lightWords
		? ([line, mix(line, BLACK, 0.2), mix(line, BLACK, 0.45)] as const)
		: ([mix(line, WHITE, 0.25), line, mix(line, BLACK, 0.35)] as const);
	return {
		...flat,
		letter,
		letterSoft: nearest(letter, cover, [0.15, 0.1, 0.05, 0], grounds),
		title: firstReadable(shades(mix(line, letter, 0.5)), grounds, TEXT),
		brass,
		onBrass
	};
}

/** The paper, and what is drawn on it. */
function papered(parts: BookParts): Partial<BookParts> {
	const { page, ink } = parts;
	const dark = contrastRatio(page, BLACK) < contrastRatio(ink, BLACK);
	// A wash of the ink, as far as the ink still reads on it.
	const wash = (most: number) =>
		nearestGround(
			[1, 0.75, 0.5, 0.25, 0].map((share) => mix(page, ink, most * share)),
			ink
		);
	const [raised, picked] = [wash(0.09), wash(0.17)];
	const grounds = [page, raised, picked];
	const scheme = dark ? 'dark' : 'light';
	const bubble = bubbleOn(page, raised, ink, dark);
	const reads = (color: string) => firstReadable(shades(color), grounds, TEXT);
	const purple = dark ? '#dcb4ec' : '#5c2f6e';
	return {
		dark: dark || undefined,
		raised,
		picked,
		inkSoft: nearest(ink, page, [0.25, 0.18, 0.1, 0], grounds),
		edge: firstReadable(shades(mix(page, ink, 0.5)), grounds, EDGE),
		wear: mix(page, ink, 0.4),
		wearEdge: mix(page, ink, 0.6),
		leaf: mix(page, ink, 0.12),
		leafLine: mix(page, ink, 0.45),
		bubble,
		bubbleOwn: mix(bubble, ink, 0.18),
		onPaper: {
			...TEAM_TEXT[scheme],
			'--traveller-text': reads(purple),
			'--code-number': reads(purple),
			'--code-string': reads(dark ? '#9bd8b2' : '#2c5320'),
			'--code-literal': reads(dark ? '#f3c877' : '#7a3d08'),
			'--danger': firstReadable(shades(dark ? '#8c2a1c' : '#e8705f'), [ink], TEXT),
			'--danger-edge': firstReadable(shades(dark ? '#f08a7b' : '#8c2a1c'), grounds, EDGE)
		}
	};
}

/** The first of `grounds` that `ink` reads on, else the last, the page itself. */
const nearestGround = (grounds: string[], ink: string) =>
	grounds.find((ground) => contrastRatio(ink, ground) >= TEXT) ?? grounds[grounds.length - 1];

/** A message's colour: lighter than light paper and darker than dark, where that can be told. */
function bubbleOn(page: string, raised: string, ink: string, dark: boolean): string {
	const choices = [
		mix(page, dark ? BLACK : WHITE, 0.75),
		mix(page, ink, 0.13),
		mix(page, ink, 0.2)
	];
	return (
		choices.find((choice) =>
			[page, raised].every((ground) => contrastRatio(choice, ground) > 1.15)
		) ?? choices[0]
	);
}

/** How much of the lettering's colour the ribbons' rims need to stand out from the cover. */
function rimOf({ cover, letter, rim, ribbon1, ribbon2, ribbon3, ribbonOnCover }: BookParts) {
	const ribbons = [ribbon1, ribbon2, ribbon3, ribbonOnCover];
	return (
		[rim, 0.55, 0.65, 0.75, 0.85].find((share) =>
			ribbons.every((ribbon) => contrastRatio(mix(ribbon, letter, share), cover) >= EDGE)
		) ?? 1
	);
}

/** `parts` with a person's own colours in place of the look's. */
export function ownParts(look: BookParts, own: OwnBookColors): BookParts {
	if (Object.keys(own).length === 0) return look;
	const parts: BookParts = { ...look, ...own };
	const hide = !!(own.cover || own.line);
	const paper = !!(own.page || own.ink);
	if (paper) Object.assign(parts, papered(parts));
	if (hide) Object.assign(parts, covered(parts, !!own.cover));
	if (own.heading || paper) {
		const grounds = [parts.page, parts.raised, parts.picked];
		const main = own.heading ?? look.accent;
		parts.accent = firstReadable(shades(main), grounds, TEXT);
		if (own.heading) parts.rule = own.heading;
		parts.onPaper = {
			...parts.onPaper,
			'--on-accent': firstReadable([parts.page, WHITE, BLACK], [parts.accent], TEXT)
		};
	}
	if (own.ribbon1) parts.ribbonOnCover = own.ribbon1;
	const inkOn = (ribbon: string) =>
		firstReadable([look.letter, WHITE, '#1d1408', BLACK], [ribbon], TEXT);
	parts.ribbonInks = [
		inkOn(parts.ribbon1),
		inkOn(parts.ribbon2),
		inkOn(parts.ribbon3),
		inkOn(parts.ribbonOnCover)
	];
	parts.rim = rimOf(parts);
	// What was set by hand went with the colours it was set for.
	const { exact } = look;
	parts.exact = {
		...(!paper && { page: exact?.page }),
		...(!paper && !hide && { book: exact?.book }),
		...(!hide && { tray: exact?.tray, frame: exact?.frame })
	};
	return parts;
}
