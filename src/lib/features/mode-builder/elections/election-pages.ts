import { spansAt } from '#lib/core/data/ruleset/deal-counts.ts';
import type { ElectionParts } from '#lib/core/data/ruleset/read-election.ts';
import { cardsOf, questsAt, roleOf, tracksOf, trackPowers } from '#lib/core/elections/rules.ts';
import { cardName, powerName, roleName, teamName } from '#lib/features/elections/election-words.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import type { FlowPage, SubStep } from '../flow-pages.ts';

/**
 * What each step of a game of elections opens to, as `flow-pages.ts` does for a game on the board
 * (Trevor picked "each step opens its own page", 2026-12-23): what `core/elections/game.ts` does
 * with this file at this many players.
 */

/** Not set in the file, so its card goes nowhere. */
const NOWHERE = '';

function dealSteps(game: ElectionParts, players: number): SubStep[] {
	const spans = spansAt(game.setup, players) ?? {};
	const learners = game.types.filter((role) => role.sees?.length && spans[role.id]?.most);
	/** The roles it learns by name, or only their teams. */
	const learns = (role: ElectionParts['types'][number]) => {
		if (role.seesUpTo !== undefined && players > role.seesUpTo)
			return t('election-designer.page.noOne', { count: players });
		const seen = role.sees ?? [];
		const names =
			role.seesAs === 'team'
				? seen.map((id) => teamName(game, roleOf(game, id)?.alignment ?? ''))
				: seen.map((id) => roleName(game, id));
		return t('election-designer.page.whoIs', {
			names: intl.list([...new Set(names)], { type: 'disjunction' })
		});
	};
	return [
		{
			id: 'roles',
			path: 'game.setup',
			icon: 'deal',
			title: t('election-designer.flow.deal'),
			line: t('election-designer.page.dealLine')
		},
		...(learners.length
			? [
					{
						id: 'learn',
						path: 'game.types',
						icon: 'show' as const,
						title: t('election-designer.page.learn'),
						rows: learners.map((role) => ({ label: role.one, value: learns(role) }))
					}
				]
			: [])
	];
}

/** Each quest's name and what `value` says of it. */
const questRows = (
	game: ElectionParts,
	players: number,
	value: (quest: { size: number; fails: number }) => string
) =>
	questsAt(game, players).map((quest, i) => ({
		label: game.election.words.round.replace('{number}', String(i + 1)),
		value: value(quest)
	}));

function nominateSteps(game: ElectionParts, players: number): SubStep[] {
	const { words, leaderLimitAbove, quests } = game.election;
	return [
		{
			id: 'leader',
			path: 'game.election',
			icon: 'nominator',
			title: words.leader,
			line: t('election-designer.page.leaderLine')
		},
		quests
			? {
					id: 'pick',
					path: 'game.election.quests',
					icon: 'players',
					title: t('election-designer.page.pickTeam'),
					rows: questRows(game, players, ({ size }) =>
						t('modes.designer.playerCount', { count: size })
					)
				}
			: {
					id: 'pick',
					path: 'game.election',
					icon: 'players',
					title: t('election-designer.page.pickOne', { partner: words.partner }),
					line: t('election-designer.page.pickOneLine')
				},
		// Term limits hold only for a leader and one partner.
		...(leaderLimitAbove !== undefined && !quests
			? [
					{
						id: 'limits',
						path: 'game.election',
						icon: 'restricted' as const,
						title: t('election-designer.page.limits'),
						rows: [
							{
								label: t('election-designer.page.last', { role: words.partner }),
								value: t('election-designer.page.always')
							},
							{
								label: t('election-designer.page.last', { role: words.leader }),
								value: t('election-designer.page.above', { count: leaderLimitAbove })
							}
						]
					}
				]
			: [])
	];
}

function voteSteps(game: ElectionParts, players: number): SubStep[] {
	const { words, failLimit, failLimitWins, policies } = game.election;
	const elected = policies?.electedWin;
	return [
		{
			id: 'vote',
			path: 'game.election',
			icon: 'vote',
			title: t('election-designer.page.everyone'),
			rows: [
				{ label: t('game-flow.how'), value: t('game-flow.together') },
				{
					label: t('game-flow.needed', { count: players }),
					value: t('game-flow.votes', { count: Math.floor(players / 2) + 1 })
				}
			]
		},
		{
			id: 'failed',
			path: 'game.election',
			icon: 'warning',
			title: words.failTrack,
			line: failLimitWins
				? t('election-designer.page.failWin', {
						count: failLimit,
						team: teamName(game, failLimitWins)
					})
				: t('election-designer.page.failCard', { count: failLimit })
		},
		...(elected
			? [
					{
						id: 'elected',
						path: 'game.wins',
						icon: 'achievement' as const,
						title: t('election-designer.page.elected', {
							role: roleName(game, elected.role),
							partner: words.partner
						}),
						line: t('election-designer.page.electedLine', {
							team: teamName(game, roleOf(game, elected.role)?.alignment ?? ''),
							count: elected.from,
							card: cardName(game, elected.card)
						})
					}
				]
			: [])
	];
}

function enactSteps(game: ElectionParts): SubStep[] {
	const { words, policies } = game.election;
	if (!policies) return [];
	const { leader, partner } = words;
	const { veto } = policies;
	const path = 'game.election.policies';
	return [
		{
			id: 'deck',
			path,
			icon: 'copy',
			title: t('election-designer.page.deck'),
			rows: policies.cards.map((card) => ({
				label: card.name,
				value: String(policies.deck[card.id] ?? 0)
			}))
		},
		{
			id: 'draw',
			path,
			icon: 'deal',
			title: t('election-designer.page.draw', { leader, count: policies.draw }),
			line: t('election-designer.page.drawLine')
		},
		{
			id: 'enact',
			path,
			icon: 'check',
			title: t('election-designer.page.enact', { partner }),
			line: t('election-designer.page.enactLine')
		},
		...(veto
			? [
					{
						id: 'veto',
						path,
						icon: 'restricted' as const,
						title: t('election-designer.page.veto'),
						line: t('election-designer.page.vetoLine', {
							count: veto.from,
							card: cardName(game, veto.card),
							leader,
							partner
						})
					}
				]
			: [])
	];
}

/** The spaces that give a power at this table size, in track order. */
function powerSteps(game: ElectionParts, players: number): SubStep[] {
	const path = 'game.election.policies';
	const { words, policies } = game.election;
	const steps = tracksOf(game).flatMap(({ card, length }) =>
		trackPowers(game, card, players).flatMap((power, i): SubStep[] =>
			// The last space wins the game, so its power is never used.
			power && i + 1 < length
				? [
						{
							id: `${card}-${i + 1}`,
							path,
							icon: 'demon',
							title: powerName(game, power),
							line: t(`elections.powerLine.${power}`, {
								leader: words.leader,
								count: policies?.draw ?? 0
							}),
							rows: [
								{
									label: t('election-designer.page.space'),
									value: t('election-designer.page.spaceOf', {
										card: cardName(game, card),
										number: i + 1
									})
								}
							]
						}
					]
				: []
		)
	);
	return steps.length
		? steps
		: [
				{
					id: 'none',
					path,
					icon: 'demon',
					title: t('common.none'),
					line: t('election-designer.page.noPowers', { count: players })
				}
			];
}

function questSteps(game: ElectionParts, players: number): SubStep[] {
	const path = 'game.election.quests';
	const cards = cardsOf(game);
	const fail = cards.find((card) => card.fails)?.name ?? '';
	return [
		{
			id: 'play',
			path,
			icon: 'copy',
			title: t('election-designer.page.playCard'),
			rows: cards.map((card) => ({
				label: card.name,
				value: card.playedBy
					? intl.list(card.playedBy.map((team) => teamName(game, team)))
					: t('election-designer.page.anyone')
			}))
		},
		{
			id: 'sinks',
			path,
			icon: 'warning',
			title: t('election-designer.page.sinks'),
			rows: questRows(game, players, ({ fails }) =>
				t('elections.cardCount', { count: fails, card: fail })
			)
		}
	];
}

/** Every step of a game of elections, opened, in the order it is played. */
export function electionPages(
	game: ElectionParts,
	players: number,
	wins: readonly { id: string; name: string; line: string }[]
): FlowPage[] {
	const { min, max } = game.setup;
	const { policies, quests } = game.election;
	return [
		{
			id: 'setup',
			icon: 'bag',
			title: t('game-flow.setUp'),
			layout: 'steps',
			steps: [
				{
					id: 'device',
					path: NOWHERE,
					icon: 'publicTown',
					title: t('election-designer.page.device'),
					line: t('election-designer.page.deviceLine')
				},
				{
					id: 'seats',
					path: 'game.setup',
					icon: 'players',
					title: t('game-flow.seats'),
					rows: [
						{
							label: t('game-flow.players'),
							value: min === max ? String(min) : t('game-flow.playersRange', { min, max })
						}
					]
				}
			]
		},
		{
			id: 'deal',
			icon: 'deal',
			title: t('modes.designer.deal'),
			layout: 'steps',
			steps: dealSteps(game, players)
		},
		{
			id: 'nominate',
			icon: 'nominator',
			title: t('election-designer.flow.nominate'),
			layout: 'steps',
			steps: nominateSteps(game, players)
		},
		{
			id: 'vote',
			icon: 'vote',
			title: t('election-designer.flow.vote'),
			layout: 'list',
			steps: voteSteps(game, players)
		},
		...(quests
			? [
					{
						id: 'quest',
						icon: 'copy',
						title: t('election-designer.flow.quest'),
						layout: 'steps',
						steps: questSteps(game, players)
					} satisfies FlowPage
				]
			: []),
		...(policies
			? [
					{
						id: 'enact',
						icon: 'copy',
						title: t('election-designer.flow.enact'),
						layout: 'steps',
						steps: enactSteps(game)
					} satisfies FlowPage
				]
			: []),
		...(policies?.tracks.some((track) => track.powers)
			? [
					{
						id: 'power',
						icon: 'demon',
						title: t('election-designer.flow.power'),
						layout: 'list',
						steps: powerSteps(game, players)
					} satisfies FlowPage
				]
			: []),
		{
			id: 'over',
			icon: 'alignment',
			title: t('modes.designer.over'),
			layout: 'list',
			steps: wins.map(({ id, name, line }) => ({
				id,
				path: 'game.wins',
				icon: 'achievement',
				title: name,
				line: line.charAt(0).toLocaleUpperCase() + line.slice(1)
			}))
		}
	];
}
