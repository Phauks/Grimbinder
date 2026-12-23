/**
 * What each step of a secret word game opens to, as `flow-pages.ts` does for a game on the board
 * (Trevor picked "each step opens its own page", 2026-12-23): what `core/word-games/clues.ts`
 * does with this file.
 */
import type { WordParts } from '#lib/core/data/ruleset/read-word.ts';
import { called, oddRoles, type WordRole } from '#lib/core/word-games/rules.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import type { FlowPage, SubStep } from '../flow-pages.ts';
import { deviceStep, NOWHERE, overPage, seatsStep, wordsStep } from '../table/page-steps.ts';
import { holders } from './word-lines.ts';

const CARDS = 'game.cards';
const CLUES = 'game.clues';
const VOTE = 'game.vote';

const names = (roles: readonly WordRole[]) => intl.list(roles.map(called));
/** A role is called "the Imposter" mid-sentence, so one that starts a title needs its capital. */
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function setUpSteps(game: WordParts): SubStep[] {
	const { setup, word, clues } = game;
	const counted = oddRoles(game).filter((role) => role.count);
	const rounds = clues.rounds?.most ?? 1;
	return [
		deviceStep(),
		seatsStep(CARDS, setup),
		wordsStep('game.word', word.list, word.master?.one),
		...(word.grid
			? [
					{
						id: 'grid',
						path: 'game.word',
						icon: 'show' as const,
						title: t('round-pages.grid'),
						line: t('round-pages.gridLine', { count: word.grid })
					}
				]
			: []),
		...(counted.length
			? [
					{
						id: 'roles',
						path: CARDS,
						icon: 'tag' as const,
						title: t('round-pages.roles'),
						rows: counted.map((role) => ({ label: role.many, value: holders(role) }))
					}
				]
			: []),
		...(rounds > 1
			? [
					{
						id: 'rounds',
						path: CLUES,
						icon: 'countOff' as const,
						title: t('round-pages.clueRounds'),
						line: t('round-pages.upToRounds', { count: rounds })
					}
				]
			: [])
	];
}

function dealSteps(game: WordParts): SubStep[] {
	const { master } = game.word;
	const unnamed = game.types.some((role) => role.card !== 'none');
	return [
		...(master
			? [
					{
						id: 'writer',
						path: 'game.word',
						icon: 'pen' as const,
						title: t('round-pages.writes', { role: master.one }),
						line: t('round-pages.writesLine')
					}
				]
			: []),
		{
			id: 'cards',
			path: CARDS,
			icon: 'deal',
			title: t('round-pages.cardEach'),
			line: t('election-designer.page.dealLine'),
			rows: game.types.map((role) => ({
				label: role.rest ? role.many : role.one,
				value: t(`word-designer.holds.${role.card}`)
			}))
		},
		{
			id: 'look',
			path: NOWHERE,
			icon: 'show',
			title: t('round-pages.look'),
			line: t(unnamed ? 'round-pages.lookUnnamed' : 'round-pages.lookLine')
		}
	];
}

function clueSteps(game: WordParts): SubStep[] {
	const { by, rounds } = game.clues;
	const late = game.types.filter((role) => role.notFirst);
	const most = rounds?.most ?? 1;
	return [
		{
			id: 'first',
			path: late.length ? CARDS : NOWHERE,
			icon: 'random',
			title: t('round-pages.first'),
			line: late.length
				? t('round-pages.firstNot', { roles: names(late) })
				: t('round-pages.firstAny')
		},
		{
			id: 'clue',
			path: CLUES,
			icon: by === 'draw' ? 'pen' : 'players',
			title: t('round-pages.clue'),
			line: t(`word-designer.by.${by}`)
		},
		...(most > 1
			? [
					{
						id: 'again',
						path: CLUES,
						title: t('round-pages.againClues'),
						ask: { back: 'clue', loop: 'yes' as const }
					}
				]
			: [])
	];
}

function voteSteps(game: WordParts): SubStep[] {
	const once = game.vote.until === 'once';
	const guessers = game.types.filter((role) => role.guess);
	return [
		{
			id: 'vote',
			path: VOTE,
			icon: 'vote',
			title: t('election-designer.page.everyone'),
			rows: [
				{ label: t('game-flow.how'), value: t('game-flow.together') },
				{
					label: t('round-pages.tied'),
					value: t(once ? 'round-pages.tiedOnce' : 'round-pages.tiedWon')
				}
			]
		},
		...(once
			? []
			: [
					{
						id: 'out',
						path: VOTE,
						icon: 'dead' as const,
						title: t('round-pages.out'),
						line: t('round-pages.outLine')
					}
				]),
		...(guessers.length
			? [
					{
						id: 'guess',
						path: CARDS,
						icon: 'asksText' as const,
						title: capital(t('round-pages.guess', { roles: names(guessers) })),
						line: t('round-pages.guessLine')
					}
				]
			: []),
		once
			? {
					id: 'shown',
					path: NOWHERE,
					icon: 'show',
					title: t('round-pages.shown'),
					line: t('round-pages.shownLine')
				}
			: {
					id: 'goesOn',
					path: VOTE,
					icon: 'countOff',
					title: t('round-pages.goesOn'),
					line: t('round-pages.goesOnLine')
				}
	];
}

function pointsStep({ points }: WordParts['vote']): SubStep[] {
	if (!points) return [];
	const { caught, escaped, guessed, goal } = points;
	const row = (label: string, count: number) => ({ label, value: String(count) });
	return [
		{
			id: 'points',
			path: VOTE,
			icon: 'countOff',
			title: t('round-pages.points'),
			rows: [
				row(t('round-pages.points.caught'), caught),
				row(t('round-pages.points.escaped'), escaped),
				row(t('round-pages.points.guessed'), guessed),
				...(goal ? [row(t('round-pages.points.goal'), goal)] : [])
			]
		}
	];
}

/** Every step of a secret word game, opened, in the order it is played. */
export function wordPages(
	game: WordParts,
	wins: readonly { id: string; name: string; line: string }[]
): FlowPage[] {
	return [
		{
			id: 'setup',
			icon: 'bag',
			title: t('game-flow.setUp'),
			layout: 'steps',
			steps: setUpSteps(game)
		},
		{
			id: 'deal',
			icon: 'deal',
			title: t('word-designer.cards'),
			layout: 'steps',
			steps: dealSteps(game)
		},
		{
			id: 'clues',
			icon: game.clues.by === 'draw' ? 'pen' : 'players',
			title: t('word-designer.clues'),
			layout: 'steps',
			steps: clueSteps(game)
		},
		{
			id: 'vote',
			icon: 'nominator',
			title: t('word-designer.flow.vote'),
			layout: 'steps',
			steps: voteSteps(game)
		},
		overPage(VOTE, wins, pointsStep(game.vote))
	];
}
