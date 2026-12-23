<script lang="ts">
	import { spansAt } from '#lib/core/data/ruleset/deal-counts.ts';
	import { teamTone } from '#lib/core/data/character-type.ts';
	import type { NightParts } from '#lib/core/data/ruleset/read-night.ts';
	import { tableShown } from '#lib/core/modes/table-edit.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import FlowChart, { type FlowLine, type FlowStep } from '../FlowChart.svelte';
	import { ruleWords } from '../dealing/rule-words.ts';
	import type { FlowTeam } from '../dealing/TeamCounts.svelte';
	import { roleName, winLine } from './night-lines.ts';

	/**
	 * How a one night game plays, on the Game designer's flowchart: its teams and roles, then
	 * the deal, the one night, what everyone learned, and the vote that ends it. Every step
	 * comes from the file, and tapping one goes to its settings.
	 */
	interface Props {
		game: NightParts;
		current?: string;
		/** The number of players it is shown at, a usual table's until one is picked. */
		chosen?: number;
		onPlayers: (players: number) => void;
		onPick: (part: string) => void;
		/** The parts the test in view plays through, and those where a test fails (M100). */
		tested?: ReadonlySet<string>;
		failed?: ReadonlySet<string>;
		/** How the game's tests went, over the chart. */
		lines?: readonly FlowLine[];
	}
	let { game, current, chosen, onPlayers, onPick, tested, failed, lines }: Props = $props();

	const { setup } = $derived(game);
	const { cards, dice } = $derived(game.night);
	const players = $derived(tableShown(game, chosen));
	/** How many of each a table is dealt; a game of cards says how many are in the box. */
	const spans = $derived(spansAt(setup, players));

	const teams = $derived(
		game.alignments.map((team): FlowTeam => {
			const roles = game.types.filter((role) => role.alignment === team.id);
			const ids = new Set(roles.map((role) => role.id));
			return {
				id: team.id,
				name: team.name,
				tone: teamTone(team.id, game),
				informed: !!cards?.wakes.some(
					(wake) => ids.has(wake.role) && wake.sees?.some((id) => ids.has(id))
				),
				roles: roles.map((role) => {
					const most = role.most ?? 1;
					const count = spans ? (spans[role.id] ?? { least: 0, most: 0 }) : { least: most, most };
					return {
						id: role.id,
						name: count.most === 1 ? role.one : role.many,
						count,
						...(spans ? { why: ruleWords(setup.counts?.[role.id], '') } : {})
					};
				})
			};
		})
	);

	const deal = $derived.by(() => {
		if (cards) return t('night-designer.flow.dealCards', { count: cards.centre });
		return t(
			dice?.two?.includes(players)
				? 'night-designer.flow.dealTwoDice'
				: 'night-designer.flow.dealDice'
		);
	});
	const night = $derived.by(() => {
		if (dice)
			return t('night-designer.flow.nightDice', {
				role: roleName(game, dice.taker),
				takes: dice.takes
			});
		const wakes = cards?.wakes ?? [];
		const [first, last] = [wakes[0], wakes.at(-1)];
		if (!first || !last) return t('night-designer.flow.nightNone');
		return t('night-designer.flow.nightCards', {
			count: wakes.length,
			first: roleName(game, first.role),
			last: roleName(game, last.role)
		});
	});
	const learned = $derived.by(() => {
		if (cards) return t('night-designer.flow.learnedLine');
		return t(dice?.peek ? 'night-designer.flow.sawPeek' : 'night-designer.flow.sawLine');
	});
	const round = $derived<FlowStep[]>([
		{
			part: 'night',
			id: 'night',
			icon: 'night',
			title: t('night-designer.flow.night'),
			line: night
		},
		{
			part: 'night',
			id: 'learn',
			icon: 'show',
			title: t(cards ? 'night-designer.flow.learned' : 'night-designer.flow.saw'),
			line: learned
		},
		{
			part: 'wins',
			id: 'day',
			icon: 'day',
			title: t('night-designer.flow.day'),
			line: t('night-designer.flow.dayLine', { count: game.vote.least })
		}
	]);
	const wins = $derived([
		...game.alignments.flatMap(({ id, name, wins }) =>
			wins ? [{ id: `team-${id}`, name, line: winLine(game, wins) }] : []
		),
		...game.types.flatMap(({ id, many, alsoWins }) =>
			alsoWins ? [{ id: `role-${id}`, name: many, line: winLine(game, alsoWins) }] : []
		)
	]);
</script>

<FlowChart
	players={{ min: setup.min, max: setup.max, shown: players, onchange: onPlayers }}
	{teams}
	dealt={spans && players}
	deal={{ part: 'setup', id: 'deal', icon: 'deal', title: t('modes.designer.deal'), line: deal }}
	{round}
	winPart="wins"
	{wins}
	{current}
	{onPick}
	{tested}
	{failed}
	{lines}
/>
