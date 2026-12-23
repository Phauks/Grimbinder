import { spansAt } from '#lib/core/data/ruleset/deal-counts.ts';
import type { DiceNight, NightParts } from '#lib/core/data/ruleset/read-night.ts';
import type { Wake } from '#lib/core/one-night/edit.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import { spanText } from '#lib/features/setup/span-text.ts';
import type { FlowPage, SubStep } from '../flow-pages.ts';
import { roleName, wakeLine } from './night-lines.ts';

/**
 * What each step of a one night game opens to, as `flow-pages.ts` does for a game on the board
 * (Trevor picked "each step opens its own page", 2026-12-23): what `core/one-night/` does with
 * this file at this many players.
 */

/** Not set in the file, so its card goes nowhere. */
const NOWHERE = '';

const NIGHT = 'game.night';

const twoDice = (dice: DiceNight, players: number) => !!dice.two?.includes(players);
const followersAt = (dice: DiceNight, players: number) => dice.followers?.at[String(players)];

function setUpSteps(game: NightParts, players: number): SubStep[] {
	const { setup, types } = game;
	const { cards } = game.night;
	const { min, max } = setup;
	const optional = types.filter((role) => role.optional);
	return [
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
		},
		...(cards
			? [
					{
						id: 'cards',
						path: 'game.setup',
						icon: 'copy' as const,
						title: t('night-designer.page.cards', { count: players + cards.centre }),
						line: t('night-designer.page.cardsLine', { count: cards.centre })
					}
				]
			: []),
		...optional.map((role): SubStep => ({
			id: `add-${role.id}`,
			path: 'game.types',
			icon: 'add',
			title: t('night-designer.page.optional', { role: role.one }),
			line: t('night-designer.page.optionalFrom', {
				role: roleName(game, role.optional?.instead ?? ''),
				count: role.optional?.from ?? min
			})
		})),
		{
			id: 'clock',
			path: NOWHERE,
			icon: 'timer',
			title: t('night-designer.page.clock'),
			line: t('night-designer.page.clockLine')
		}
	];
}

function dealSteps(game: NightParts, players: number): SubStep[] {
	const { setup, types } = game;
	const { cards, dice } = game.night;
	const spans = spansAt(setup, players) ?? {};
	const dealt = types.flatMap((role) => {
		const span = spans[role.id];
		return span?.most ? [{ role, span }] : [];
	});
	return [
		{
			id: 'roles',
			path: 'game.setup',
			icon: 'deal',
			title: t('night-designer.page.oneEach'),
			line: t('election-designer.page.dealLine'),
			...(dealt.length
				? {
						rows: dealt.map(({ role, span }) => ({
							label: span.least === 1 && span.most === 1 ? role.one : role.many,
							value: spanText(span)
						}))
					}
				: {})
		},
		...(cards?.centre
			? [
					{
						id: 'centre',
						path: NIGHT,
						icon: 'hide' as const,
						title: t('night-designer.page.centre', { count: cards.centre }),
						line: t('night-designer.page.centreLine')
					}
				]
			: []),
		...(dice
			? [
					{
						id: 'dice',
						path: NIGHT,
						icon: 'random' as const,
						title: t(
							twoDice(dice, players) ? 'night-designer.page.rollTwo' : 'night-designer.page.roll'
						),
						line: t('night-designer.page.rollLine')
					}
				]
			: [])
	];
}

/** A night of dice: everyone at their hour, what the taker does, and who joins it. */
function diceSteps(game: NightParts, dice: DiceNight, players: number): SubStep[] {
	const two = twoDice(dice, players);
	const taker = roleName(game, dice.taker);
	const join = followersAt(dice, players);
	return [
		{
			id: 'hours',
			path: NIGHT,
			icon: 'night',
			title: t('night-designer.page.hours'),
			line: t(two ? 'night-designer.page.hoursTwo' : 'night-designer.page.hoursOne', { taker }),
			rows: [
				{
					label: t('night-designer.page.hoursLabel'),
					value: t('game-flow.playersRange', { min: 1, max: dice.sides })
				}
			]
		},
		{
			id: 'takes',
			path: NIGHT,
			icon: 'demon',
			title: t('night-designer.page.takes', { taker, takes: dice.takes }),
			line: t('night-designer.page.takesLine')
		},
		// With two dice each, no one peeks (`canPeek`).
		...(dice.peek && !two
			? [
					{
						id: 'peek',
						path: NIGHT,
						icon: 'show' as const,
						title: t('night-designer.page.peek'),
						line: t('night-designer.page.peekLine', { taker })
					}
				]
			: []),
		...(join && dice.followers
			? [
					{
						id: 'followers',
						path: NIGHT,
						icon: 'players' as const,
						title: t('night-designer.page.joins', {
							taker,
							count: join.count,
							followers: join.count === 1 ? dice.followers.one : dice.followers.many
						}),
						rows: [
							{
								label: t('game-flow.who'),
								value: t(
									join.watchers ? 'night-designer.page.watchers' : 'night-designer.page.anyoneElse'
								)
							}
						]
					}
				]
			: [])
	];
}

/** What a role finds out once every card has moved (`learnedBy`); nothing for one that doesn't. */
function learns(game: NightParts, wake: Wake): string {
	const seen = (wake.sees ?? []).map((id) => roleName(game, id));
	const what: string[] = [];
	if (wake.copies) what.push(t('night-designer.page.learns.copied'));
	if (seen.length)
		what.push(
			t('election-designer.page.whoIs', { names: intl.list(seen, { type: 'disjunction' }) })
		);
	if (wake.swap?.sees) what.push(t('night-designer.page.learns.took'));
	if (wake.ownCard) what.push(t('night-designer.page.learns.own'));
	if (wake.look) what.push(t('night-designer.page.learns.looked'));
	if (wake.alone) what.push(t('night-designer.page.learns.alone', { count: wake.alone }));
	return what.join('. ');
}

function learnSteps(game: NightParts, players: number): SubStep[] {
	const { cards, dice } = game.night;
	const again: SubStep = {
		id: 'again',
		path: NOWHERE,
		icon: 'countOff',
		title: t('night-designer.page.again'),
		line: t('night-designer.page.againLine')
	};
	const rows: { label: string; value: string }[] = [];
	for (const wake of cards?.wakes ?? []) {
		const value = learns(game, wake);
		if (value) rows.push({ label: roleName(game, wake.role), value });
	}
	if (dice) {
		const join = followersAt(dice, players);
		rows.push({ label: t('game-flow.everyone'), value: t('night-designer.page.learns.awake') });
		if (dice.peek && !twoDice(dice, players))
			rows.push({
				label: t('night-designer.page.awakeAlone'),
				value: t('night-designer.page.learns.die')
			});
		if (join && dice.followers) {
			const taker = roleName(game, dice.taker);
			const mates = join.count > 1 ? [t('night-designer.page.learns.eachOther')] : [];
			const knows = join.takerHidden
				? mates
				: [t('election-designer.page.whoIs', { names: taker }), ...mates];
			rows.push({
				label: join.count === 1 ? dice.followers.one : dice.followers.many,
				value: knows.join('. ') || t('night-designer.page.learns.notTaker', { taker })
			});
		}
	}
	return rows.length
		? [
				again,
				{
					id: 'learns',
					path: NIGHT,
					icon: 'show',
					title: t('night-designer.page.finds'),
					rows
				}
			]
		: [again];
}

function daySteps(game: NightParts): SubStep[] {
	const { least } = game.vote;
	const takers = game.types.filter((role) => role.takesOne);
	return [
		{
			id: 'talk',
			path: NOWHERE,
			icon: 'day',
			title: t('game-flow.talk'),
			line: t('night-designer.page.talkLine')
		},
		{
			id: 'vote',
			path: 'game.wins',
			icon: 'vote',
			title: t('election-designer.page.everyone'),
			rows: [
				{ label: t('game-flow.how'), value: t('game-flow.together') },
				{ label: t('night-designer.page.for'), value: t('night-designer.page.anyoneElse') }
			]
		},
		{
			id: 'out',
			path: 'game.wins',
			icon: 'dead',
			title: t('night-designer.page.out'),
			line: t('night-designer.page.outLine'),
			rows: [
				{
					label: t('night-designer.page.least'),
					value: t('game-flow.votes', { count: least })
				}
			]
		},
		...takers.map((role): SubStep => ({
			id: `takes-${role.id}`,
			path: 'game.types',
			icon: 'nominated',
			title: t('night-designer.page.takesOne', { role: role.one }),
			line: t('night-designer.page.takesOneLine')
		}))
	];
}

/** Every step of a one night game, opened, in the order it is played. */
export function nightPages(
	game: NightParts,
	players: number,
	wins: readonly { id: string; name: string; line: string }[]
): FlowPage[] {
	const { cards, dice } = game.night;
	const wakes = cards?.wakes ?? [];
	const steps = dice
		? diceSteps(game, dice, players)
		: wakes.map((wake): SubStep => ({
				id: `wake-${wake.role}`,
				path: NIGHT,
				icon: 'night',
				title: roleName(game, wake.role),
				line: wakeLine(game, wake)
			}));
	return [
		{
			id: 'setup',
			icon: 'bag',
			title: t('game-flow.setUp'),
			layout: 'steps',
			steps: setUpSteps(game, players)
		},
		{
			id: 'deal',
			icon: 'deal',
			title: t('modes.designer.deal'),
			layout: 'steps',
			steps: dealSteps(game, players)
		},
		{
			id: 'night',
			icon: 'night',
			title: t('night-designer.flow.night'),
			layout: dice ? 'list' : 'order',
			steps: steps.length
				? steps
				: [
						{
							id: 'none',
							path: NIGHT,
							icon: 'night',
							title: t('night-designer.flow.nightNone')
						}
					]
		},
		{
			id: 'learn',
			icon: 'show',
			title: t(cards ? 'night-designer.flow.learned' : 'night-designer.flow.saw'),
			layout: 'steps',
			steps: learnSteps(game, players)
		},
		{
			id: 'day',
			icon: 'day',
			title: t('night-designer.flow.day'),
			layout: 'steps',
			steps: daySteps(game)
		},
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
