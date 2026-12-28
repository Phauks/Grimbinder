<script lang="ts">
	/**
	 * One person's games broken down (Trevor, 2026-12-28): how often they won, as each
	 * {Role}, on each script, and with and against each other player. History's Stats tab as
	 * a player, and a player pressed in a {Host}'s Players table.
	 */
	import { breakdown, winRate, type Mate, type Play, type Tally } from '#lib/core/stats/index.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { loadOfficialData, officialData } from '#lib/features/characters/game-data.svelte.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { tableGame } from '#lib/features/modes/table-games.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import StatCards from '#lib/ui/layout/StatCards.svelte';
	import DataTable, { type DataSort } from '#lib/ui/table/DataTable.svelte';
	import type { DataColumn } from '#lib/ui/table/data-column.ts';
	import { gameTeams } from './history-games.ts';
	import { nextSort, sortRows } from './stat-rows.ts';

	interface Props {
		plays: readonly Play[];
		/** The reader's own games, so the cards say "You won". */
		mine?: boolean;
	}
	let { plays, mine = false }: Props = $props();

	$effect(() => void loadOfficialData().catch((e: unknown) => reportError(e, { area: 'history' })));
	const characters = $derived(
		new Map(officialData.current?.characters.map((c) => [c.id as string, c]) ?? [])
	);

	const found = $derived(breakdown(plays));
	const kinds = $derived(new Set(plays.map((play) => play.game)));
	const percent = (tally: Tally) => {
		const rate = winRate(tally.wins, tally.decided);
		return rate === undefined ? t('common.none') : intl.number(rate, { style: 'percent' });
	};
	const card = (label: string, tally: Tally | undefined) => ({
		label,
		value: intl.number(tally?.wins ?? 0),
		...(tally?.decided ? { share: percent(tally) } : {})
	});
	const cards = $derived([
		{ label: t('history.games'), value: intl.number(found.all.games) },
		card(t(mine ? 'history.youWon' : 'history.won'), found.all),
		// Each side's own only among one game's, whose sides they are.
		...(kinds.size === 1
			? gameTeams([...kinds][0]).map((team) =>
					card(t('history.wonAs', { team: team.name }), found.teams[team.id])
				)
			: [])
	]);

	const width = (u: number, share = 1) => `minmax(calc(${u} * var(--u)), ${share}fr)`;
	/** A win rate as a whole percentage, for a column's filter and sort. */
	const rateOf = (tally: Tally) => {
		const rate = winRate(tally.wins, tally.decided);
		return rate === undefined ? undefined : Math.round(rate * 100);
	};
	const MOST_PLAYED = { column: 'games', direction: 'descending' } as const;

	// ── {Role}s and scripts: the same columns, a different name ──
	type Column = 'name' | 'games' | 'wins' | 'rate';
	type Row = Tally & { name?: string };
	const characterName = (row: (typeof found.characters)[number]) =>
		characters.get(row.characterId)?.name ?? row.name ?? row.characterId;
	const columns = <T extends Row>(
		label: string,
		name: (row: T) => string
	): DataColumn<Column, T>[] => [
		{
			id: 'name',
			label,
			rowHeader: true,
			sortable: true,
			width: width(9, 2.4),
			value: name
		},
		{
			id: 'games',
			label: t('history.games'),
			sortable: true,
			align: 'end',
			width: width(4),
			value: (row) => row.games
		},
		{
			id: 'wins',
			label: t('history.wins'),
			sortable: true,
			align: 'end',
			wide: true,
			width: width(4),
			value: (row) => row.wins
		},
		{
			id: 'rate',
			label: t('history.winRate'),
			sortable: true,
			align: 'end',
			width: width(5),
			value: rateOf
		}
	];
	const sorted = <T extends Row>(
		rows: readonly T[],
		sort: DataSort<Column>,
		name: (row: T) => string
	) =>
		sortRows(rows, sort, (row, column) =>
			column === 'name' ? name(row) : column === 'rate' ? rateOf(row) : row[column]
		);
	let characterSort = $state<DataSort<Column>>(MOST_PLAYED);
	const characterRows = $derived(sorted(found.characters, characterSort, characterName));
	let scriptSort = $state<DataSort<Column>>(MOST_PLAYED);
	const scriptRows = $derived(sorted(found.scripts, scriptSort, (row) => row.name));

	// ── Other players ──
	type MateColumn = 'name' | 'games' | 'same' | 'together' | 'other' | 'against';
	const mateValue = (mate: Mate, column: MateColumn) =>
		column === 'name'
			? mate.name
			: column === 'games'
				? mate.games
				: column === 'same'
					? mate.same.games
					: column === 'other'
						? mate.other.games
						: rateOf(column === 'together' ? mate.same : mate.other);
	const mateColumns = $derived<DataColumn<MateColumn, Mate>[]>(
		(
			[
				['name', t('history.player'), width(7, 2)],
				['games', t('history.games'), width(4)],
				['same', t('history.sameTeam'), width(6)],
				['together', t('history.wonTogether'), width(5)],
				['other', t('history.otherTeam'), width(6)],
				['against', t('history.wonAgainst'), width(5)]
			] as const
		).map(([id, label, track]) => ({
			id,
			label,
			width: track,
			sortable: true,
			...(id === 'name' ? { rowHeader: true } : { align: 'end' as const }),
			value: (mate: Mate) => mateValue(mate, id)
		}))
	);
	let mateSort = $state<DataSort<MateColumn>>(MOST_PLAYED);
	const mateRows = $derived(sortRows(found.players, mateSort, mateValue));
</script>

<div class="breakdown">
	<PageSection title={t('history.summary')}>
		<StatCards stats={cards} testid="played-summary" />
	</PageSection>

	<PageSection title={t('history.characters')} collapsible storageKey="history.own.characters">
		<DataTable
			label={t('history.characters')}
			testid="play-characters"
			columns={columns(t('history.character'), characterName)}
			rows={characterRows}
			key={(row) => row.characterId}
			sort={characterSort}
			onSort={(c) => (characterSort = nextSort(characterSort, c, ['name']) as DataSort<Column>)}
			narrow="hide"
			none={{ icon: 'yourCharacter', text: t('none.characters') }}
		>
			{#snippet cell(row, column)}
				{#if column.id === 'name'}
					<!-- A role of a game without a board has no token to show. -->
					{#if tableGame(row.game)}{characterName(row)}{:else}<CharacterPiece
							template="badge"
							characterId={row.characterId}
							character={characters.get(row.characterId)}
							alignment={row.team}
							text={characterName(row)}
							interactive={false}
						/>{/if}
				{:else if column.id === 'rate'}
					{percent(row)}
				{:else}
					{intl.number(row[column.id])}
				{/if}
			{/snippet}
		</DataTable>
	</PageSection>

	<!-- Games without a board have no scripts. -->
	{#if found.scripts.length}
		<PageSection title={t('history.scripts')} collapsible storageKey="history.own.scripts">
			<DataTable
				label={t('history.scripts')}
				testid="play-scripts"
				columns={columns(t('history.script'), (row: Row & { name: string }) => row.name)}
				rows={scriptRows}
				key={(row) => row.name}
				sort={scriptSort}
				onSort={(c) => (scriptSort = nextSort(scriptSort, c, ['name']) as DataSort<Column>)}
				narrow="hide"
				none={{ icon: 'script', text: t('none.scripts') }}
			>
				{#snippet cell(row, column)}
					{#if column.id === 'name'}
						{row.name}
					{:else if column.id === 'rate'}
						{percent(row)}
					{:else}
						{intl.number(row[column.id])}
					{/if}
				{/snippet}
			</DataTable>
		</PageSection>
	{/if}

	<PageSection title={t('history.withPlayers')} collapsible storageKey="history.own.players">
		<DataTable
			label={t('history.withPlayers')}
			testid="play-players"
			columns={mateColumns}
			rows={mateRows}
			key={(mate) => mate.name.toLocaleLowerCase()}
			sort={mateSort}
			onSort={(c) => (mateSort = nextSort(mateSort, c, ['name']) as DataSort<MateColumn>)}
			narrow="stack"
			none={{ icon: 'players', text: t('none.players') }}
		>
			{#snippet cell(mate, column)}
				{#if column.id === 'name'}
					{mate.name}
				{:else if column.id === 'together'}
					{percent(mate.same)}
				{:else if column.id === 'against'}
					{percent(mate.other)}
				{:else}
					{intl.number(mateValue(mate, column.id) as number)}
				{/if}
			{/snippet}
		</DataTable>
	</PageSection>
</div>

<style>
	.breakdown {
		display: grid;
		gap: var(--space-4);
		min-width: 0;
	}
</style>
