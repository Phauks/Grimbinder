import type { Component } from 'svelte';
import { buildParts, splitIssue } from '#lib/core/modes/builder.ts';
import { GAME_GUIDE_SECTIONS, type GuideSection } from '#lib/core/modes/format-guide.ts';
import { CONTENT_FIELDS, type ContentField } from '#lib/core/modes/index.ts';
import { modeLabel } from '#lib/features/modes/labels.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import type { Designer } from './designer.svelte.ts';
import DetailsPiece from './DetailsPiece.svelte';
import FontsPiece from './FontsPiece.svelte';
import PartPiece from './PartPiece.svelte';
import TestsPiece from './TestsPiece.svelte';
import ElectionPiece from './elections/ElectionPiece.svelte';
import { electionSections, sectionOf as electionSectionOf } from './elections/election-sections.ts';
import NightPiece from './one-night/NightPiece.svelte';
import { nightSections, sectionOf as nightSectionOf } from './one-night/night-sections.ts';
import { isRoundKind } from './rounds/round-games.ts';
import { roundSections, sectionOf as roundSectionOf } from './rounds/round-sections.ts';
import RoundPiece from './rounds/RoundPiece.svelte';
import WordPiece from './word-games/WordPiece.svelte';
import { sectionOf as wordSectionOf, wordSections } from './word-games/word-sections.ts';
import type { TableKind } from './table/table-kinds.ts';
import GameCardsPiece from './contents/GameCardsPiece.svelte';
import GameCharactersPiece from './contents/GameCharactersPiece.svelte';
import GameModesPiece from './contents/GameModesPiece.svelte';
import GameScriptsPiece from './contents/GameScriptsPiece.svelte';

/**
 * The Game designer is a list of pieces (Trevor, 2026-12-18: "Design modular so pieces can be
 * added or taken away"). Each piece is a heading in the nav on the left and one or more
 * sections in the editor beside it, which the nav moves through as one page. A new piece is a
 * component and an entry in `DESIGNER_PIECES`; taking one away is taking its entry out. The
 * page knows nothing of any piece.
 */

/** One section of the editor, one line of the nav. */
export interface DesignerSection {
	/** Where it is in the file (`details`, `game.day`, `setup.pool`), its anchor in the editor. */
	id: string;
	label: string;
	icon: IconSlot;
	/** Problems the checker finds in it. */
	problems: number;
	/** A part the file changes: a game part from its game, a setup part from standard. */
	changed?: boolean;
	/** A part, for a piece drawn from the format guide. */
	part?: GuideSection;
	/** How many of something pass, shown "4 of 5" (a game's tests). */
	tally?: { count: number; total: number };
	/** How many of something the game holds. */
	held?: number;
	/** Its settings are the file's own words and keys, shown in the coding font. */
	code?: boolean;
}

export interface PieceProps {
	designer: Designer;
	section: DesignerSection;
	/** Opens one of the game's modes or rules on the designer, by its place. */
	onOpen: (at: number) => void;
}

export interface DesignerPiece {
	/** `data-testid="mode-builder-group-<id>"` on its heading. */
	id: string;
	/** Its heading in the nav and the editor; none for a piece of one section. */
	heading?: (designer: Designer) => string | undefined;
	sections: (designer: Designer) => DesignerSection[];
	component: Component<PieceProps>;
}

/** Each part's icon in the nav; a part not named here shows the mode icon. */
const PART_ICONS: Record<string, IconSlot> = {
	terms: 'pen',
	host: 'players',
	narrator: 'sound',
	types: 'tag',
	alignments: 'alignment',
	setup: 'deal',
	latePlayers: 'latePlayer',
	playerStats: 'favourite',
	scripts: 'deal',
	day: 'day',
	nominations: 'nominator',
	death: 'dead',
	night: 'night',
	rounds: 'timer',
	rulebook: 'glossary',
	communication: 'messages',
	pool: 'bag',
	restricted: 'restricted',
	setupModifiers: 'changes',
	duplicates: 'copy',
	forced: 'lock',
	ruleChanges: 'changeKind',
	information: 'info',
	bluffs: 'demon',
	daySteps: 'day',
	winConditions: 'achievement',
	participants: 'players',
	text: 'notes',
	travellers: 'traveller',
	seats: 'seatSpot',
	deaths: 'dead',
	privateMessages: 'messages',
	counts: 'deal',
	assignment: 'random',
	towns: 'roomMap',
	betweenGames: 'history'
};
export const partIcon = (part: string): IconSlot => PART_ICONS[part] ?? 'buildMode';

function partSections(
	designer: Designer,
	parts: readonly GuideSection[],
	root: 'setup' | 'game'
): DesignerSection[] {
	return parts.map((part) => ({
		id: `${root}.${part.part}`,
		label: modeLabel('part', part.part),
		icon: partIcon(part.part),
		problems: designer.problemsIn(part.part, root),
		code: true,
		changed:
			root === 'game'
				? !!designer.baseGame && part.part in designer.gameParts
				: part.part in designer.setupParts,
		part
	}));
}

/** The section of a game the app runs that shows each of its file's problems. */
const SECTION_OF: Record<TableKind['id'], (path: string) => string | undefined> = {
	election: electionSectionOf,
	'one-night': nightSectionOf,
	word: wordSectionOf,
	ask: roundSectionOf,
	place: roundSectionOf,
	quick: roundSectionOf,
	bluff: roundSectionOf,
	rooms: (path) => roundSectionOf(path, 'rooms')
};

/** The problems with a game the app runs that none of its own sections shows. */
const ownProblems = (designer: Designer, { id }: TableKind): number =>
	designer.shownIssues.filter((i) => !SECTION_OF[id](splitIssue(i).path)).length;

const groups = buildParts();

const FONT_PATHS = ['fonts:', 'fonts.'];
const CONTENT_PATHS = CONTENT_FIELDS.flatMap((field) => [`${field}[`, `${field}:`]);

/** One kind of thing a game holds; no section in a mode or rule. */
function contentSection(
	designer: Designer,
	field: ContentField,
	label: 'characters' | 'scripts' | 'cards' | 'modes',
	icon: IconSlot,
	held: number
): DesignerSection[] {
	// A game the app runs is all rules: it holds nothing.
	if (designer.kind !== 'game' || designer.tableKind) return [];
	return [
		{
			id: field,
			label: t(`modes.contents.${label}`),
			icon,
			problems: countIn(designer, [`${field}[`, `${field}:`]),
			held
		}
	];
}

export const DESIGNER_PIECES: readonly DesignerPiece[] = [
	{
		id: 'details',
		sections: (d) => [
			{
				id: 'details',
				label: t('modes.builder.details'),
				icon: 'edit',
				code: true,
				problems: d.tableKind
					? ownProblems(d, d.tableKind)
					: d.shownIssues.length - countIn(d, ['setup.', 'game.', ...FONT_PATHS, ...CONTENT_PATHS])
			}
		],
		component: DetailsPiece
	},
	{
		// A game of its own shows in its creator's fonts, as a script can (Trevor, 2026-12-22).
		id: 'fonts',
		sections: (d) =>
			d.kind === 'game' && !d.tableKind
				? [
						{
							id: 'fonts',
							label: t('fonts.title'),
							icon: 'fonts',
							problems: countIn(d, FONT_PATHS)
						}
					]
				: [],
		component: FontsPiece
	},
	{
		// What a game of its own holds (Trevor, 2026-12-18); a mode or rule changes a game, so it
		// holds nothing.
		id: 'characters',
		heading: (d) => (d.kind === 'game' && !d.tableKind ? t('modes.contents.heading') : undefined),
		sections: (d) => contentSection(d, 'characters', 'characters', 'players', d.characters.length),
		component: GameCharactersPiece
	},
	{
		id: 'scripts',
		sections: (d) => contentSection(d, 'scripts', 'scripts', 'script', d.scripts.length),
		component: GameScriptsPiece
	},
	{
		id: 'info-tokens',
		sections: (d) => contentSection(d, 'infoTokens', 'cards', 'info', d.cards.length),
		component: GameCardsPiece
	},
	{
		id: 'modes-and-rules',
		sections: (d) => contentSection(d, 'modesAndRules', 'modes', 'fabled', d.held.length),
		component: GameModesPiece
	},
	{
		// A game of elections' own parts, in place of the board's.
		id: 'election',
		heading: (d) => (d.tableKind?.id === 'election' ? t('modes.builder.parts.game') : undefined),
		sections: (d) => (d.tableKind?.id === 'election' ? electionSections(d) : []),
		component: ElectionPiece
	},
	{
		id: 'one-night',
		heading: (d) => (d.tableKind?.id === 'one-night' ? t('modes.builder.parts.game') : undefined),
		sections: (d) => (d.tableKind?.id === 'one-night' ? nightSections(d) : []),
		component: NightPiece
	},
	{
		id: 'word',
		heading: (d) => (d.tableKind?.id === 'word' ? t('modes.builder.parts.game') : undefined),
		sections: (d) => (d.tableKind?.id === 'word' ? wordSections(d) : []),
		component: WordPiece
	},
	{
		// The games played a round at a time: of questions, places, quick guesses, made-up answers or two
		// rooms.
		id: 'round',
		heading: (d) => (isRoundKind(d.tableKind?.id) ? t('modes.builder.parts.game') : undefined),
		sections: (d) => (isRoundKind(d.tableKind?.id) ? roundSections(d, d.tableKind.id) : []),
		component: RoundPiece
	},
	{
		id: 'game',
		heading: (d) =>
			d.tableKind
				? undefined
				: d.baseGame
					? t('modes.builder.parts.gameOf', { game: d.baseGame.name })
					: t('modes.builder.parts.game'),
		sections: (d) => (d.tableKind ? [] : partSections(d, GAME_GUIDE_SECTIONS, 'game')),
		component: PartPiece
	},
	{
		id: 'any',
		heading: (d) => (d.tableKind ? undefined : t('modes.builder.parts.any')),
		sections: (d) => (d.tableKind ? [] : partSections(d, groups.any, 'setup')),
		component: PartPiece
	},
	{
		id: 'wholeGame',
		heading: (d) => (d.tableKind ? undefined : t('modes.builder.parts.wholeGame')),
		sections: (d) => (d.tableKind ? [] : partSections(d, groups.wholeGame, 'setup')),
		component: PartPiece
	},
	{
		// The game's own tests (M100), each played on the file as it is now; a mode or rule inside a
		// game has none of its own.
		id: 'tests',
		sections: (d) =>
			d.holder
				? []
				: [
						{
							id: 'tests',
							label: t('modes.tests.title'),
							icon: 'check',
							code: !d.tableKind,
							problems: (d.testsParsed?.problems.length ?? 0) > 0 ? 1 : 0,
							...(d.results
								? {
										tally: {
											count: d.results.filter((r) => r.outcome !== 'fail').length,
											total: d.results.length
										}
									}
								: {})
						}
					],
		component: TestsPiece
	}
];

/** Every part the pieces draw, for the output's summary. */
export const SETUP_PARTS: readonly GuideSection[] = [...groups.any, ...groups.wholeGame];

/** How many of the shown problems are under one of these paths. */
function countIn(designer: Designer, prefixes: readonly string[]): number {
	return designer.shownIssues.filter((i) => prefixes.some((p) => i.startsWith(p))).length;
}
