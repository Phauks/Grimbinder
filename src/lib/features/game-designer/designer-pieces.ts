import type { Component } from 'svelte';
import { buildParts, splitIssue } from '#lib/core/modes/builder.ts';
import type { GuideSection } from '#lib/core/modes/format-guide.ts';
import { CONTENT_FIELDS, type ContentField } from '#lib/core/modes/index.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import type { Designer } from './designer.svelte.ts';
import DetailsPiece from './DetailsPiece.svelte';
import FontsPiece from './FontsPiece.svelte';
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
import AdvancedPiece from './steps/AdvancedPiece.svelte';
import StepPiece from './steps/StepPiece.svelte';
import { advancedProblems, isSet, problemsOn, stepSection, STEPS } from './steps/steps.ts';

/**
 * The Game designer is a list of pieces (Trevor, 2026-12-18: "Design modular so pieces can be
 * added or taken away"). Each piece is a heading in the nav on the left and one or more
 * sections in the editor beside it, which the nav moves through as one page. A new piece is a
 * component and an entry in `DESIGNER_PIECES`; taking one away is taking its entry out. The
 * page knows nothing of any piece.
 */

/** One section of the editor, one line of the nav. */
export interface DesignerSection {
	/** Its anchor in the editor (`details`, `step.day`, `characters`). */
	id: string;
	label: string;
	icon: IconSlot;
	/** Problems the checker finds in it. */
	problems: number;
	/** A step of its game that a mode or rule changes. */
	changed?: boolean;
	/** How many of something pass, shown "4 of 5" (a game's tests). */
	tally?: { count: number; total: number };
	/** How many of something the game holds. */
	held?: number;
}

export interface PieceProps {
	designer: Designer;
	section: DesignerSection;
	/** Opens one of the game's modes or rules on the designer, by its place. */
	onOpen: (at: number) => void;
	/** Goes to a setting or card by its place in the file. */
	onJump: (path: string) => void;
}

export interface DesignerPiece {
	/** `data-testid="game-designer-group-<id>"` on its heading. */
	id: string;
	/** Its heading in the nav and the editor; none for a piece of one section. */
	heading?: (designer: Designer) => string | undefined;
	/** Its sections head themselves in the editor, so its heading is only in the nav. */
	navOnly?: true;
	sections: (designer: Designer) => DesignerSection[];
	component: Component<PieceProps>;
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
	trick: roundSectionOf,
	rooms: (path) => roundSectionOf(path, 'rooms')
};

/** The problems no other section shows, which are the file's own details. */
function detailProblems(d: Designer): number {
	const advanced = advancedProblems(d);
	const kind = d.tableKind;
	const elsewhere = ['setup.', 'game.', 'game:', ...FONT_PATHS, ...CONTENT_PATHS];
	return d.shownIssues.filter(
		(i) =>
			!advanced.includes(i) &&
			!(kind ? SECTION_OF[kind.id](splitIssue(i).path) : elsewhere.some((p) => i.startsWith(p)))
	).length;
}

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
				problems: detailProblems(d)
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
		heading: (d) => (d.tableKind?.id === 'election' ? t('modes.designer.plays') : undefined),
		sections: (d) => (d.tableKind?.id === 'election' ? electionSections(d) : []),
		component: ElectionPiece
	},
	{
		id: 'one-night',
		heading: (d) => (d.tableKind?.id === 'one-night' ? t('modes.designer.plays') : undefined),
		sections: (d) => (d.tableKind?.id === 'one-night' ? nightSections(d) : []),
		component: NightPiece
	},
	{
		id: 'word',
		heading: (d) => (d.tableKind?.id === 'word' ? t('modes.designer.plays') : undefined),
		sections: (d) => (d.tableKind?.id === 'word' ? wordSections(d) : []),
		component: WordPiece
	},
	{
		// The games played a round at a time: of questions, places, quick guesses, made-up answers or two
		// rooms.
		id: 'round',
		heading: (d) => (isRoundKind(d.tableKind?.id) ? t('modes.designer.plays') : undefined),
		sections: (d) => (isRoundKind(d.tableKind?.id) ? roundSections(d, d.tableKind.id) : []),
		component: RoundPiece
	},
	{
		// Every rule of a game on the board, under the step of play it changes (Trevor, 2026-12-24).
		id: 'steps',
		heading: (d) => (d.tableKind ? undefined : t('modes.designer.plays')),
		navOnly: true,
		sections: (d) =>
			d.tableKind
				? []
				: STEPS.map((step) => {
						const cards: readonly string[] = step.cards;
						return {
							id: stepSection(step.id),
							label: t(`modes.step.${step.id}`),
							icon: step.icon,
							problems: cards.reduce((sum, card) => sum + problemsOn(d, card), 0),
							changed: d.kind !== 'game' && cards.some((card) => isSet(d, card))
						};
					}),
		component: StepPiece
	},
	{
		// What only someone writing files needs, with the File guide.
		id: 'advanced',
		sections: (d) => [
			{
				id: 'advanced',
				label: t('modes.designer.advanced'),
				icon: 'fileGuide',
				problems: advancedProblems(d).length
			}
		],
		component: AdvancedPiece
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

const setup = buildParts();
/** Every setup part, for the output's summary. */
export const SETUP_PARTS: readonly GuideSection[] = [...setup.any, ...setup.wholeGame];

/** How many of the shown problems are under one of these paths. */
function countIn(designer: Designer, prefixes: readonly string[]): number {
	return designer.shownIssues.filter((i) => prefixes.some((p) => i.startsWith(p))).length;
}
