import { buildParts, cardFields, newPartValue, splitIssue } from '#lib/core/modes/builder.ts';
import { GAME_GUIDE_SECTIONS, type GuideSection } from '#lib/core/modes/format-guide.ts';
import { GAME_PARTS } from '#lib/core/data/ruleset/parts/index.ts';
import {
	draftTeams,
	halfChanged,
	halfRestored,
	type DraftTeam,
	type TeamHalf
} from '#lib/core/modes/team-parts.ts';
import { ID_PARTS } from '#lib/core/modes/entry-ids.ts';
import type { PlainMessageKey } from '#lib/i18n/catalog.ts';
import { modeLabel } from '#lib/features/modes/labels.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import type { Designer } from '../designer.svelte.ts';
import { fileFields } from '../file-fields.ts';
import { newChoice } from '../choice-edit.ts';
import { newStat } from '../stat-edit.ts';

/**
 * The steps of a game on the Game designer (Trevor picked A, 2026-12-24: "only what the game
 * uses"): every rule a file can set is a card under the step of play it changes, so all of what
 * wins is in one place, and what deals in another. A step shows the cards in use; the rest are
 * added from its list.
 */

/** Where each side's name and colour are set. */
export const SIDES = 'game.alignments';
/** How each side wins: the same part of the file, on a card of its own. */
export const WINS = 'game.alignments.win';

/** The numbers kept for each player, whose first starts as lives. */
export const STATS = 'game.playerStats';

/** What players choose in secret, whose first is rock paper scissors. */
export const CHOICES = 'game.secretChoices';

export interface Step {
	id: string;
	icon: IconSlot;
	/** Its cards, each a part of the file (`game.day`, `setup.pool`) or a half of one (`WINS`). */
	cards: readonly string[];
	/** The part it is outlined at on How it plays. */
	flow?: string;
}

export const STEPS = [
	{ id: 'teams', icon: 'alignment', cards: [SIDES, 'game.types'], flow: 'types' },
	{
		id: 'setup',
		icon: 'bag',
		cards: [
			'game.setup',
			'game.host',
			'game.scripts',
			'game.latePlayers',
			STATS,
			'setup.pool',
			'setup.forced',
			'setup.restricted',
			'setup.duplicates',
			'setup.counts',
			'setup.setupModifiers',
			'setup.assignment',
			'setup.travellers',
			'setup.bluffs',
			'setup.seats',
			'setup.participants',
			'setup.towns'
		],
		flow: 'setup'
	},
	{
		id: 'night',
		icon: 'night',
		cards: ['game.night', 'game.narrator', 'setup.information'],
		flow: 'night'
	},
	{
		id: 'day',
		icon: 'day',
		cards: ['game.day', 'game.nominations', CHOICES, 'setup.daySteps'],
		flow: 'day'
	},
	{ id: 'deaths', icon: 'dead', cards: ['game.death', 'setup.deaths'], flow: 'death' },
	{
		id: 'winning',
		icon: 'achievement',
		cards: [WINS, 'setup.winConditions'],
		flow: 'alignments'
	},
	{ id: 'talking', icon: 'messages', cards: ['game.communication', 'setup.privateMessages'] },
	{
		id: 'whole',
		icon: 'timer',
		cards: ['game.rounds', 'setup.ruleChanges', 'setup.text', 'setup.betweenGames']
	},
	{ id: 'words', icon: 'glossary', cards: ['game.terms', 'game.rulebook'] }
] as const satisfies readonly Step[];
export type StepId = (typeof STEPS)[number]['id'];

/** A step's section on the designer. */
export const stepSection = (id: string): string => `step.${id}`;

/** The step whose section this is. */
export const stepAt = (section: string): (Step & { id: StepId }) | undefined =>
	STEPS.find((step) => stepSection(step.id) === section);

/** The step a card is under. */
export const stepOfCard = (card: string) =>
	STEPS.find((step) => (step.cards as readonly string[]).includes(card));

/** The card a place in the file is on; How it plays names a part, whose wins are what it shows. */
export const cardOf = (path: string): string | undefined => {
	if (path === SIDES) return WINS;
	const [, part] = /^((?:game|setup)\.\w+)/.exec(path) ?? [];
	if (part === SIDES) return /^game\.alignments\[\d+\]\.win/.test(path) ? WINS : SIDES;
	return part && stepOfCard(part) ? part : undefined;
};

/** The step a part a file changes is under, by its name on a conflict (`game.day`, `pool`). */
const stepOfPart = (part: string) => stepOfCard(part.startsWith('game.') ? part : `setup.${part}`);

const halfOf = (card: string): TeamHalf => (card === SIDES ? 'sides' : 'wins');

/**
 * The steps a part of a mode is under, in the game that holds it: a mode's sides say both who is on
 * them and how they win, so the step is whichever differs from the game.
 */
export function stepsOfPart(part: string, own: unknown, game: unknown) {
	if (part !== SIDES) return [stepOfPart(part)];
	const changed = [SIDES, WINS].filter((card) => halfChanged(own, game, halfOf(card)));
	return (changed.length ? changed : [SIDES, WINS]).map(stepOfCard);
}

const setupGroups = buildParts();
const GUIDES: ReadonlyMap<string, GuideSection> = new Map([
	...GAME_GUIDE_SECTIONS.map((g) => [`game.${g.part}`, g] as const),
	...[...setupGroups.any, ...setupGroups.wholeGame].map((g) => [`setup.${g.part}`, g] as const)
]);
/** The format guide's section a card's settings come from. */
export const guideOf = (card: string): GuideSection => GUIDES.get(card === WINS ? SIDES : card)!;

/** A card's name. */
export function cardLabel(card: string): string {
	if (card === SIDES) return t('modes.designer.sides');
	if (card === WINS) return t('modes.designer.wins');
	return modeLabel('part', guideOf(card).part);
}

/** What a card is for, in a line. */
export function cardAbout(card: string): string {
	if (card === SIDES) return t('modes.designer.sidesAbout');
	if (card === WINS) return t('modes.designer.winsAbout');
	return t(`modes.partAbout.${guideOf(card).part}` as PlainMessageKey);
}

/** The sides as the file has them, or its game's. */
export const teamsOf = (d: Designer): DraftTeam[] =>
	draftTeams(d.gameParts.alignments ?? d.baseGame?.parts.alignments);

const textOf = (v: unknown): string => (typeof v === 'string' ? v : '');

/** The character types to pick from, the file's or its game's. */
export const typeOptions = (d: Designer): { value: string; label: string }[] =>
	draftTeams(d.gameParts.types ?? d.baseGame?.parts.types).flatMap((type) => {
		const id = textOf(type.id);
		return id ? [{ value: id, label: textOf(type.many) || textOf(type.one) || id }] : [];
	});

const partOf = (card: string) => guideOf(card).part;
export const isGameCard = (card: string) => card.startsWith('game.');
const inFile = (d: Designer, card: string) =>
	partOf(card) in (isGameCard(card) ? d.gameParts : d.setupParts);
/** A part every game has to say. */
const isRequired = (card: string) =>
	isGameCard(card) && GAME_PARTS[partOf(card) as keyof typeof GAME_PARTS].fallback === undefined;

/** Whether the file sets a card: for the two halves of the sides, the one that differs. */
export function isSet(d: Designer, card: string): boolean {
	if (!inFile(d, card)) return false;
	if (card !== SIDES && card !== WINS) return true;
	const base = d.baseGame?.parts.alignments;
	if (base === undefined) return true;
	const half = halfOf(card);
	const { alignments } = d.gameParts;
	if (d.openHalves.includes(half) || halfChanged(alignments, base, half)) return true;
	// The same as the game in both, and neither asked for: both, so nothing in the file is hidden.
	const other = half === 'sides' ? 'wins' : 'sides';
	return !d.openHalves.includes(other) && !halfChanged(alignments, base, other);
}

/** Whether a card can't be taken away: a whole game has to say it. */
export const isFixed = (d: Designer, card: string) => d.kind === 'game' && isRequired(card);
export const isShown = (d: Designer, card: string) => isSet(d, card) || isFixed(d, card);

/** Adds a card to the file, starting as its game plays it, or as a game that leaves it out does. */
export function addCard(d: Designer, card: string) {
	const guide = guideOf(card);
	const fresh = () => {
		if (card === STATS) return [newStat([])];
		if (card === CHOICES) return [newChoice([])];
		return guide.list ? [newPartValue(guide)] : newPartValue(guide);
	};
	if (!isGameCard(card)) return d.set(['setup', guide.part], fresh());
	if (card === SIDES || card === WINS) {
		d.openHalves = inFile(d, card) ? [...d.openHalves, halfOf(card)] : [halfOf(card)];
		if (inFile(d, card)) return;
	}
	const { fallback } = GAME_PARTS[guide.part as keyof typeof GAME_PARTS];
	const start = d.baseGame?.parts[guide.part] ?? fallback;
	const none = start === undefined || (Array.isArray(start) && start.length === 0);
	d.setGamePart(guide.part, none ? fresh() : start);
}

/** Takes a card out of the file: its game's own rule plays again. */
export function removeCard(d: Designer, card: string) {
	const { part } = guideOf(card);
	if (!isGameCard(card)) return d.set(['setup', part], undefined);
	const base = d.baseGame?.parts[part];
	if ((card !== SIDES && card !== WINS) || base === undefined)
		return d.setGamePart(part, undefined);
	d.openHalves = d.openHalves.filter((half) => half !== halfOf(card));
	d.setGamePart(part, halfRestored(d.gameParts[part], base, halfOf(card)));
}

/** The steps a mode or rule changes. */
export const changedSteps = (d: Designer) =>
	STEPS.filter((step) => step.cards.some((card) => isSet(d, card)));

/** The settings of the cards in use that only a file's text can say. */
export const textFields = (d: Designer) =>
	STEPS.flatMap((step) => step.cards as readonly string[])
		.filter((card) => card !== WINS && isShown(d, card) && !guideOf(card).list)
		.flatMap((card) => {
			const guide = guideOf(card);
			const value = (isGameCard(card) ? d.gameParts : d.setupParts)[guide.part];
			const kind = (value as { kind?: string } | undefined)?.kind;
			return cardFields(guide, kind).asText.map((field) => ({ card, field }));
		});

/** The ids that write themselves, for whoever has to change one by hand. */
export const entryIds = (d: Designer) =>
	ID_PARTS.flatMap((part) =>
		draftTeams(d.gameParts[part]).map((entry, i) => ({
			at: ['game', part, i, 'id'],
			path: `game.${part}[${i}].id`,
			id: textOf(entry.id),
			name: textOf(entry.many) || textOf(entry.name) || textOf(entry.term) || `${i + 1}`
		}))
	);

/** Whether a place in the file is a setting under Advanced. */
function underAdvanced(d: Designer, path: string): boolean {
	const [top] = path.split(/[.[]/);
	return (
		fileFields(d).advanced.some((f) => f.name === top) ||
		(!d.tableKind &&
			(entryIds(d).some((entry) => entry.path === path) ||
				textFields(d).some(({ card, field }) => {
					const at = `${isGameCard(card) ? 'game' : 'setup'}.${guideOf(card).part}.${field.name}`;
					return path === at || path.startsWith(`${at}.`) || path.startsWith(`${at}[`);
				})))
	);
}

/** The problems under Advanced. */
export const advancedProblems = (d: Designer): string[] =>
	d.shownIssues.filter((issue) => underAdvanced(d, splitIssue(issue).path));

/** The problems on a card. */
export const problemsOn = (d: Designer, card: string): number =>
	d.shownIssues.filter((issue) => {
		const { path } = splitIssue(issue);
		if (underAdvanced(d, path)) return false;
		// The part itself is a problem of its first half: a new game has no sides yet.
		return path === SIDES ? card === SIDES : cardOf(path) === card;
	}).length;
