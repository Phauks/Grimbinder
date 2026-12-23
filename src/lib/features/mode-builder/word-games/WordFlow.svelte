<script lang="ts">
	import { teamTone } from '#lib/core/data/character-type.ts';
	import type { WordParts } from '#lib/core/data/ruleset/read-word.ts';
	import { tableShown } from '#lib/core/modes/table-edit.ts';
	import { oddRoles } from '#lib/core/word-games/rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import FlowChart, { type FlowLine, type FlowStep } from '../FlowChart.svelte';
	import FlowOpened from '../FlowOpened.svelte';
	import type { FlowTeam } from '../dealing/TeamCounts.svelte';
	import { setUpStep } from '../table/page-steps.ts';
	import { dealLine, holders, winLine } from './word-lines.ts';
	import { wordPages } from './word-pages.ts';

	/**
	 * How a secret word game plays, on the Game designer's flowchart: its sides and roles, then
	 * the cards, the clues and the vote, round again until a side has won when it votes that way.
	 * Every step comes from the file, and tapping one opens its
	 * own page (`word-pages.ts`), whose details go to their settings.
	 */
	interface Props {
		game: WordParts;
		current?: string;
		/** The number of players it is shown at, a usual table's until one is picked. */
		chosen?: number;
		onPlayers: (players: number) => void;
		/** Goes to an editor section (`game.vote`). */
		onPick: (path: string) => void;
		/** The editor's sections. */
		places: ReadonlySet<string>;
		/** The step whose page is open; none, the chart. */
		open?: string;
		/** The parts the test in view plays through, and those where a test fails (M100). */
		tested?: ReadonlySet<string>;
		failed?: ReadonlySet<string>;
		/** How the game's tests went, over the chart. */
		lines?: readonly FlowLine[];
	}
	let {
		game,
		current,
		chosen,
		onPlayers,
		onPick,
		places,
		open = $bindable(),
		tested,
		failed,
		lines
	}: Props = $props();

	const { setup, clues, vote } = $derived(game);
	const players = $derived(tableShown(game, chosen));
	const others = $derived(oddRoles(game).reduce((sum, r) => sum + (r.count?.first ?? 1), 0));

	const teams = $derived(
		game.alignments.map(({ id, name }): FlowTeam => {
			const roles = game.types.filter((role) => role.alignment === id);
			return {
				id,
				name,
				tone: teamTone(id, game),
				// No one is told who is on their side.
				informed: false,
				roles: roles.map((role) => {
					const count = role.rest ? Math.max(0, players - others) : (role.count?.first ?? 1);
					return {
						id: role.id,
						name: count === 1 ? role.one : role.many,
						count: { least: count, most: count },
						why: holders(role)
					};
				})
			};
		})
	);
	const round = $derived<FlowStep[]>([
		{
			part: 'clues',
			id: 'clues',
			icon: clues.by === 'draw' ? 'pen' : 'players',
			title: t('word-designer.clues'),
			line: t(`word-designer.flow.${clues.by}`, { count: clues.rounds?.most ?? 1 })
		},
		{
			part: 'vote',
			id: 'vote',
			icon: 'nominator',
			title: t('word-designer.flow.vote'),
			line: t(`word-designer.flow.${vote.until}`)
		}
	]);
	const wins = $derived(
		game.alignments.flatMap(({ id, name }) => {
			const line = winLine(game, id);
			return line ? [{ id: `team-${id}`, name, line }] : [];
		})
	);
	const pages = $derived(wordPages(game, wins));
	const picker = $derived({
		min: setup.min,
		max: setup.max,
		shown: players,
		onchange: onPlayers
	});
</script>

<FlowOpened {pages} bind:open players={picker} {onPick} {places} {failed}>
	{#snippet chart(onOpen)}
		<FlowChart
			players={picker}
			dealt={players}
			{teams}
			before={setUpStep(pages[0]!)}
			deal={{
				part: 'cards',
				id: 'deal',
				icon: 'deal',
				title: t('word-designer.cards'),
				line: dealLine(game)
			}}
			{round}
			winPart="vote"
			won={vote.until === 'won' ? t('word-designer.flow.hasWon') : undefined}
			next={t('word-designer.clues')}
			{wins}
			{current}
			onPick={(part) => onPick(`game.${part}`)}
			{onOpen}
			{tested}
			{failed}
			{lines}
		/>
	{/snippet}
</FlowOpened>
