<script lang="ts">
	import { spansAt } from '#lib/core/data/ruleset/deal-counts.ts';
	import { teamTone } from '#lib/core/data/character-type.ts';
	import type { ElectionParts } from '#lib/core/data/ruleset/read-election.ts';
	import { tableShown } from '#lib/core/modes/table-edit.ts';
	import { cardsOf, roleOf, tracksOf } from '#lib/core/elections/rules.ts';
	import { cardName, roleName, teamName } from '#lib/features/elections/election-words.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import FlowChart, { type FlowLine, type FlowStep } from '../FlowChart.svelte';
	import { ruleWords } from '../dealing/rule-words.ts';
	import type { FlowTeam } from '../dealing/TeamCounts.svelte';

	/**
	 * How a game of elections plays, on the Game designer's flowchart: its teams and roles at a
	 * number of players, then a round, nominated, voted on and played with cards or on a quest,
	 * until a team has won. Every step comes from the file, and tapping one goes to its settings.
	 */
	interface Props {
		game: ElectionParts;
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

	const { min, max } = $derived(game.setup);
	const players = $derived(tableShown(game, chosen));
	const spans = $derived(spansAt(game.setup, players) ?? {});
	const election = $derived(game.election);
	const { leader, partner } = $derived(election.words);
	const { policies, quests } = $derived(election);

	const teams = $derived(
		game.alignments.map((team): FlowTeam => {
			const roles = game.types.filter((role) => role.alignment === team.id);
			return {
				id: team.id,
				name: team.name,
				tone: teamTone(team.id, game),
				informed: roles.some((role) =>
					role.sees?.some((id) => roleOf(game, id)?.alignment === team.id)
				),
				roles: roles.map((role) => {
					const count = spans[role.id] ?? { least: 0, most: 0 };
					return {
						id: role.id,
						name: count.most === 1 ? role.one : role.many,
						count,
						why: ruleWords(game.setup.counts?.[role.id], '')
					};
				})
			};
		})
	);

	const failedWins = $derived(election.failLimitWins);
	const vote = $derived<FlowStep>({
		part: 'election',
		id: 'vote',
		icon: 'players',
		title: t('election-designer.flow.vote'),
		line: failedWins
			? t('election-designer.flow.voteWin', {
					count: election.failLimit,
					team: teamName(game, failedWins)
				})
			: t('election-designer.flow.voteCard', { count: election.failLimit })
	});
	const round = $derived<FlowStep[]>([
		{
			part: 'election',
			id: 'nominate',
			icon: 'nominator',
			title: t('election-designer.flow.nominate'),
			line: quests
				? t('election-designer.flow.nominateTeam', { leader })
				: t('election-designer.flow.nominateOne', { leader, partner })
		},
		vote,
		...(quests
			? [
					{
						part: 'election.quests',
						id: 'quest',
						icon: 'copy',
						title: t('election-designer.flow.quest'),
						line: t('election-designer.flow.questLine')
					} satisfies FlowStep
				]
			: []),
		...(policies
			? [
					{
						part: 'election.policies',
						id: 'enact',
						icon: 'copy',
						title: t('election-designer.flow.enact'),
						line: t('election-designer.flow.enactLine', { leader, partner, count: policies.draw })
					} satisfies FlowStep
				]
			: []),
		...(policies?.tracks.some((track) => track.powers)
			? [
					{
						part: 'election.policies',
						id: 'power',
						icon: 'demon',
						title: t('election-designer.flow.power'),
						line: t('election-designer.flow.powerLine', { leader })
					} satisfies FlowStep
				]
			: [])
	]);

	/** Every way this team wins, in a line. */
	function winLine(team: string): string {
		const ways = tracksOf(game)
			.filter((track) => cardsOf(game).find((c) => c.id === track.card)?.alignment === team)
			.map(({ card, length }) =>
				t(quests ? 'election-designer.win.quests' : 'election-designer.win.track', {
					count: length,
					card: cardName(game, card)
				})
			);
		const elected = policies?.electedWin;
		if (elected && roleOf(game, elected.role)?.alignment === team)
			ways.push(
				t('election-designer.win.elected', {
					role: roleName(game, elected.role),
					partner,
					count: elected.from,
					card: cardName(game, elected.card)
				})
			);
		if (policies?.killedWin?.alignment === team)
			ways.push(
				t('election-designer.win.killed', { role: roleName(game, policies.killedWin.role) })
			);
		if (failedWins === team)
			ways.push(t('election-designer.win.failed', { count: election.failLimit }));
		const chance = quests?.lastChance;
		if (chance && roleOf(game, chance.role)?.alignment === team)
			ways.push(
				t('election-designer.win.named', {
					role: roleName(game, chance.role),
					target: roleName(game, chance.target)
				})
			);
		return ways.length
			? t('election-designer.win', { ways: intl.list(ways, { type: 'disjunction' }) })
			: '';
	}
</script>

<FlowChart
	players={{ min, max, shown: players, onchange: onPlayers }}
	{teams}
	dealt={players}
	deal={{
		part: 'setup',
		id: 'deal',
		icon: 'deal',
		title: t('modes.designer.deal'),
		line: t('election-designer.flow.deal')
	}}
	{round}
	winPart="wins"
	won={t('modes.designer.won')}
	next={leader}
	wins={game.alignments.map(({ id, name }) => ({ id, name, line: winLine(id) }))}
	{current}
	{onPick}
	{tested}
	{failed}
	{lines}
/>
