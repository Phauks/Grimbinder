/**
 * A round of a game the app runs with cards and a clock as the screens its
 * players see, in order (Trevor picked "The round, screen by screen", 2026-12-23): the Game
 * designer draws them to be tapped and changed, and How it plays lists them.
 */
import { SEAT_NAMES } from '#lib/core/item-tests/table.ts';
import type { AskParts } from '#lib/core/data/ruleset/read-ask.ts';
import type { BluffParts } from '#lib/core/data/ruleset/read-bluff.ts';
import type { PlaceParts } from '#lib/core/data/ruleset/read-place.ts';
import type { QuickParts } from '#lib/core/data/ruleset/read-quick.ts';
import { cardRank, suitIcon } from '#lib/features/trick-games/trick-words.ts';
import { suitOf, wholeDeck, type TrickParts } from '#lib/core/data/ruleset/read-trick.ts';
import type { AskRole, AskSearch } from '#lib/core/word-games/ask-rules.ts';
import { insideRole, outsideRole } from '#lib/core/word-games/place-rules.ts';
import type { WordList } from '#lib/core/word-games/word-lists.ts';
import { wordSources } from '#lib/features/word-games/word-sources.svelte.ts';
import { formatClock } from '#lib/features/word-games/clock-text.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import { roomsRound } from './rooms-screens.ts';
import type { RoundGame } from './round-games.ts';

export interface RoundScreen {
	/** What its tests' steps and the flowchart call it (`core/item-tests/*-forms.ts`). */
	id: string;
	icon: IconSlot;
	title: string;
	/** What happens on it, on How it plays. */
	line: string;
	/** The same in a few words, under its drawing. */
	small: string;
	/** What is drawn: a player's card, or a clock, a question and the answers to tap. */
	card?: true;
	clock?: string;
	heading?: string;
	keys?: readonly string[];
	/** Or two rooms: how many go over each way, or the two cards that meet in one or don't. */
	rooms?: { over: number } | { meet: readonly string[] };
	/** What else its tests call it, as with one name for every round. */
	also?: readonly string[];
	/** The settings on it, as the file keeps them. */
	holds: RegExp;
}

export interface Round {
	/** What comes before the screens, where the cards have a section of their own. */
	deal?: RoundScreen;
	screens: readonly RoundScreen[];
	/** Where the way a round is won is set: a screen, or a part with a section of its own. */
	winPart: string;
	wins: { id: string; name: string; line: string }[];
}

const [ANA, BEN] = SEAT_NAMES;
/** A clock's length in seconds, as its screen shows it. */
const clockOf = (seconds: number) => formatClock(seconds * 1000);

/** The word list setup starts with, or the first. */
export const listOf = (id: string | undefined): WordList => wordSources.shownList(id);
/** A role in a sentence: "the Tipster", "a Werewolf". */
const called = (role: { called?: string; one: string } | undefined) =>
	role?.called || role?.one || '';
/** How a side wins, in a line; nothing for a side that can't. */
const winLine = (ways: string[]) =>
	ways.length
		? t('round-designer.win', { ways: intl.list([...new Set(ways)], { type: 'disjunction' }) })
		: '';

function askRound(game: AskParts): Round {
	const { questions, ending, types } = game;
	const name = questions.answerer.one;
	const { answers } = questions;
	const roleOf = (id: string): AskRole | undefined => types.find((role) => role.id === id);

	/** The screen where someone is looked for. */
	const search = ({ seek, by, seconds }: AskSearch) => {
		const role = called(roleOf(seek));
		const many = by === undefined ? '' : (roleOf(by)?.many ?? '');
		const small =
			by === undefined
				? t('round-designer.ask.everyoneNames', { role })
				: t('round-designer.ask.theyName', { many, role });
		return {
			small,
			line:
				by !== undefined && seconds
					? t('round-designer.ask.theyNameIn', { many, role, clock: clockOf(seconds) })
					: small,
			heading: t('round-designer.ask.who', { role }),
			keys: [ANA, BEN],
			...(seconds ? { clock: clockOf(seconds) } : {})
		};
	};
	const { found, missed } = ending;
	const finder = found.finder && {
		line: t('round-designer.ask.finderFirst', { role: called(roleOf(found.seek)) }),
		heading: t('round-designer.ask.isIt', { role: called(roleOf(found.seek)) }),
		keys: [t('word-games.voteYes'), t('word-games.voteNo')]
	};
	const loses = t('round-designer.ask.everyoneLoses');

	const seen = types.filter((role) => role.card === 'word').map((role) => role.one);
	const screens: RoundScreen[] = [
		{
			id: 'cards',
			icon: 'deal',
			title: t('round-designer.ask.cards'),
			small: t('round-designer.ask.cardsSmall', { count: types.length }),
			line: t('round-designer.ask.cardsLine', { names: intl.list([name, ...seen]) }),
			card: true,
			holds: /^game\.(types|word|alignments)/
		},
		{
			id: 'questions',
			icon: 'players',
			title: t('round-designer.ask.questions'),
			small: t('round-designer.ask.questionsSmall', { name }),
			line: t(answers ? 'round-designer.ask.onPhone' : 'round-designer.ask.aloud', { name }),
			clock: clockOf(questions.seconds),
			...(answers
				? {
						keys: (['yes', 'no', 'maybe', 'soClose'] as const)
							.filter((answer) => (answer in answers ? answers[answer as 'maybe'] : true))
							.map((answer) => t(`word-games.answer.${answer}`))
					}
				: { heading: t('round-designer.ask.askThe', { name }) }),
			holds: /^game\.questions/
		},
		{
			id: 'found',
			icon: 'check',
			title: t('round-designer.ask.found'),
			...search(found),
			...finder,
			holds: /^game\.ending\.found/
		},
		{
			id: 'missed',
			icon: 'close',
			title: t('round-designer.ask.missed'),
			...(missed
				? search(missed)
				: {
						small: loses,
						line: loses,
						heading: t('round-designer.ask.timeUp'),
						keys: []
					}),
			holds: /^game\.ending(?!\.found)/
		}
	];

	/** The side of whoever names them wins by it, and their own by staying hidden. */
	const rest = types.find((role) => role.rest)?.alignment;
	const ways = (team: string) =>
		[found, ...(missed ? [missed] : [])].flatMap(({ seek, by }) => {
			const role = called(roleOf(seek));
			const named = by === undefined ? rest : roleOf(by)?.alignment;
			return [
				...(named === team ? [t('round-designer.ask.whenNamed', { role })] : []),
				...(roleOf(seek)?.alignment === team
					? [t('round-designer.ask.whenNotNamed', { role })]
					: [])
			];
		});
	const wins = game.alignments.flatMap(({ id, name: side }) => {
		const line = winLine(ways(id));
		return line ? [{ id: `team-${id}`, name: side, line }] : [];
	});
	return { screens, winPart: 'alignments', wins };
}

function placeRound(game: PlaceParts): Round {
	const outside = outsideRole(game) as PlaceParts['types'][number] | undefined;
	const inside = insideRole(game) as PlaceParts['types'][number] | undefined;
	const role = called(outside);
	const { questions, accusations, points } = game;
	const sideOf = (at: typeof inside) => game.alignments.find(({ id }) => id === at?.alignment);
	const side = (team: ReturnType<typeof sideOf>, line: string) =>
		team ? [{ id: `team-${team.id}`, name: team.name, line }] : [];
	return {
		screens: [
			{
				id: 'cards',
				icon: 'deal',
				title: t('round-designer.place.cards'),
				small: t('round-designer.place.cardsSmall', { role }),
				line: t('round-designer.place.cardsLine', { role }),
				card: true,
				holds: /^game\.types/
			},
			{
				id: 'questions',
				icon: 'players',
				title: t('round-designer.place.questions'),
				small: t('round-designer.place.questionsLine'),
				line: t('round-designer.place.questionsLine'),
				clock: clockOf(questions.seconds),
				heading: t('round-designer.place.askAnyone'),
				holds: /^game\.questions/
			},
			{
				id: 'accuse',
				icon: 'nominator',
				title: t('round-designer.place.accuse'),
				small: t('round-designer.place.accuseSmall', { count: accusations.each }),
				line: t('round-designer.place.accuseLine'),
				heading: t('round-designer.ask.isIt', { role }),
				keys: [t('word-games.voteYes'), t('word-games.voteNo')],
				holds: /^game\.accusations/
			},
			{
				id: 'points',
				icon: 'achievement',
				title: t('round-designer.place.points'),
				small: t('round-designer.place.pointsLine'),
				line: t('round-designer.place.pointsLine'),
				heading: t('round-designer.points'),
				keys: score(points.accuser, points.caught),
				holds: /^game\.points/
			}
		],
		winPart: 'points',
		wins: [
			...side(sideOf(inside), t('round-designer.place.winInside', { role })),
			...side(sideOf(outside), t('round-designer.place.winOutside'))
		]
	};
}

function quickRound({ turns, words }: QuickParts): Round {
	const list = listOf(words.list);
	return {
		screens: [
			{
				id: 'turn',
				icon: 'timer',
				title: t('round-designer.quick.turn'),
				small: t('round-designer.quick.turnSmall', { clock: clockOf(turns.seconds) }),
				line: t('round-designer.quick.turnLine'),
				clock: clockOf(turns.seconds),
				heading: list.words[0],
				holds: /^game\.(words|turns)/
			},
			{
				id: 'review',
				icon: 'achievement',
				title: t('round-designer.quick.review'),
				small: t('round-designer.quick.reviewLine'),
				line: t('round-designer.quick.reviewLine'),
				keys: list.words.slice(0, 3),
				// Nothing on it is the file's to set.
				holds: /^(?!)/
			}
		],
		winPart: 'review',
		wins: [mostPoints(t('round-designer.quick.wins'))]
	};
}

function bluffRound({ answers, points }: BluffParts): Round {
	const { questions } = wordSources.shownKind(answers.kind);
	return {
		screens: [
			{
				id: 'answers',
				icon: 'asksText',
				title: t('round-designer.bluff.answers'),
				small: t('round-designer.bluff.answersSmall'),
				line: t('round-designer.bluff.answersLine'),
				card: true,
				holds: /^game\.(answers|types)/
			},
			{
				id: 'guess',
				icon: 'nominator',
				title: t('round-designer.bluff.guess'),
				small: t('round-designer.bluff.guessSmall'),
				line: t('round-designer.bluff.guessLine', { name: answers.guesser.one }),
				heading: t('round-designer.bluff.whichFake'),
				keys: questions.slice(0, 2).map(({ answer }) => answer),
				holds: /^game\.turns/
			},
			{
				id: 'points',
				icon: 'achievement',
				title: t('round-designer.bluff.points'),
				small: t('round-designer.bluff.pointsLine'),
				line: t('round-designer.bluff.pointsLine'),
				heading: t('round-designer.points'),
				keys: score(points.caught, points.away),
				holds: /^game\.points/
			}
		],
		winPart: 'points',
		wins: [mostPoints(t('round-designer.bluff.wins'))]
	};
}

function trickRound(game: TrickParts): Round {
	const { deck, end } = game;
	/** A few cards as a hand shows them: the highest of each suit. */
	const cards = wholeDeck(game)
		.filter((card, i, all) => suitOf(all[i + 1] ?? '') !== suitOf(card))
		.slice(0, 3)
		.map((card) => `${cardRank(game, card)} ${suitIcon(game, suitOf(card))}`);
	const wins =
		end.rounds !== undefined && end.points !== undefined
			? t('trick-designer.either', { rounds: end.rounds, points: end.points })
			: end.points !== undefined
				? t('trick-designer.atPoints', { count: end.points })
				: t('trick-designer.afterRounds', { count: end.rounds ?? 1 });
	return {
		screens: [
			{
				id: 'deal',
				icon: 'deal',
				title: t('trick-designer.deal'),
				small:
					deck.deal === undefined
						? t('trick-designer.dealAll')
						: t('trick-designer.dealSome', { count: deck.deal }),
				line: t('trick-designer.dealLine'),
				keys: cards,
				holds: /^game\.(pass|lead)/
			},
			{
				id: 'play',
				icon: 'vote',
				title: t('trick-designer.play'),
				small: t('trick-designer.playSmall'),
				line: t('trick-designer.playLine'),
				heading: t('trick-games.yourTurn'),
				keys: cards.slice(0, 2),
				holds: /^game\.play/
			},
			{
				id: 'points',
				icon: 'achievement',
				title: t('trick-designer.points'),
				small: t('trick-designer.pointsSmall'),
				line: t('trick-designer.pointsLine'),
				heading: t('round-designer.points'),
				keys: score(2, 5),
				holds: /^game\.(points|end)/
			}
		],
		winPart: 'points',
		wins: [
			{
				id: 'points',
				name: t(end.wins === 'fewest' ? 'trick-designer.fewest' : 'trick-designer.most'),
				line: wins
			}
		]
	};
}

const mostPoints = (line: string) => ({
	id: 'points',
	name: t('round-designer.mostPoints'),
	line
});
/** Two players' points, as a round leaves them. */
const score = (...points: number[]) =>
	points.map((n, i) =>
		t('round-designer.namePoints', { name: SEAT_NAMES[i] ?? '', points: String(n) })
	);

export function roundOf(round: RoundGame): Round {
	switch (round.kind) {
		case 'ask':
			return askRound(round.game);
		case 'place':
			return placeRound(round.game);
		case 'quick':
			return quickRound(round.game);
		case 'bluff':
			return bluffRound(round.game);
		case 'trick':
			return trickRound(round.game);
		case 'rooms':
			return roomsRound(round);
	}
}
