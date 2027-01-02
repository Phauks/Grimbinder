<script lang="ts">
	/**
	 * History's Games tab for a {Host} (Trevor, 2026-12-28, "A: Games, with a Stats tab"): every
	 * ended game, newest first. A game with a board opens read-only, to look around (Trevor,
	 * 2026-10-17); the board can reopen it. Games played without one (word, table and election
	 * games) keep only their record, so they can't be opened (Trevor, 2026-12-18).
	 */
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { GameRecord } from '#lib/core/stats/index.ts';
	import AlignmentPill from '#lib/features/board/AlignmentPill.svelte';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { forgetGame } from '#lib/features/game/forget-game.ts';
	import { gameModeName } from '#lib/features/game/game-mode-name.ts';
	import { storytellerGames } from '#lib/features/game/storyteller-games.ts';
	import { arrivedGames } from '#lib/features/game/sync/arrived-games.svelte.ts';
	import ScriptName from '#lib/features/scripts/ScriptName.svelte';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import DataTable, { type DataSort } from '#lib/ui/table/DataTable.svelte';
	import type { DataColumn } from '#lib/ui/table/data-column.ts';
	import { exportHref } from './export-hash.ts';
	import { gameName, teamName, teamSide, winningTeams } from './history-games.ts';
	import { nextSort, sortRows } from './stat-rows.ts';
	import { forgetTableRecords, tableRecords } from './table-records.ts';

	interface Props {
		/** The Game drop-down's choice: only this game's; every game when left out. */
		game?: string;
		/** The Script drop-down's choice: only this script's games. */
		script?: string;
		/** A game was deleted. */
		onForget: () => void;
	}
	let { game, script, onForget }: Props = $props();

	interface Row {
		id: string;
		/** Has a board to open and export. */
		board: boolean;
		game: string;
		name: string;
		logo?: string;
		/** The script's name; a game without a board has none. */
		script?: string;
		/** The alternative mode and special rules, named beside the script. */
		mode?: string;
		endedAt: number;
		players: number;
		/** Days begun; a game without a board counts none. */
		days?: number;
		/** The team that won, or the teams of the sides that won together. */
		teams: readonly string[];
		/** It ended with no one winning. */
		nobody: boolean;
	}

	let rows = $state.raw<Row[]>([]);
	let loaded = $state(false);

	const tableRow = (record: GameRecord): Row => {
		const teams = winningTeams(record);
		return {
			id: record.gameId,
			board: false,
			game: record.game,
			name: gameName(record.game),
			endedAt: record.endedAt,
			players: record.seats.length,
			teams,
			nobody: !teams.length && !!record.winners
		};
	};

	async function refresh() {
		try {
			const { all, ended } = await storytellerGames();
			const boards = all
				.filter((saved) => ended[saved.gameId])
				.map((saved): Row => {
					const { winner, endedAt } = ended[saved.gameId];
					const mode = gameModeName(saved.gameId, saved.ruleNames);
					return {
						id: saved.gameId,
						board: true,
						game: saved.game,
						name: saved.scriptName ?? gameName(saved.game),
						...(saved.scriptName ? { script: saved.scriptName } : {}),
						...(saved.scriptLogo ? { logo: saved.scriptLogo } : {}),
						...(mode ? { mode } : {}),
						endedAt,
						players: saved.seatCount,
						days: saved.days,
						teams: winner ? [winner] : [],
						nobody: false
					};
				});
			rows = [...boards, ...tableRecords().map(tableRow)];
		} catch (e) {
			reportError(e, { area: 'grimoire' });
		}
		loaded = true;
	}
	$effect(() => {
		// Again whenever the account brings games.
		void arrivedGames.count;
		untrack(() => void refresh());
	});

	/** The winners in their game's own words (Trevor, 2026-12-18): Villagers won, Evil won. */
	const result = (row: Row) =>
		row.teams.length
			? t('history.teamWon', {
					team: intl.list(row.teams.map((team) => teamName(row.game, team)))
				})
			: t(row.nobody ? 'history.nobodyWon' : 'history.noWinner');
	const date = (row: Row) => intl.date(row.endedAt);
	const when = (row: Row) => intl.date(row.endedAt, 'dayTime');

	type Column = 'game' | 'result' | 'date' | 'players' | 'days' | 'actions';
	const width = (u: number, share = 1) => `minmax(calc(${u} * var(--u)), ${share}fr)`;
	const columns = $derived<DataColumn<Column, Row>[]>([
		{
			id: 'game',
			label: t('history.game'),
			rowHeader: true,
			flush: true,
			sortable: true,
			width: width(9, 2),
			value: (row) => row.name
		},
		{
			id: 'result',
			label: t('history.result'),
			secondLine: true,
			sortable: true,
			width: width(8),
			value: result
		},
		{
			id: 'date',
			label: t('history.date'),
			secondLine: true,
			sortable: true,
			// Fits the longest date in one line, smaller on a phone.
			width: 'minmax(8.75rem, 1.2fr)',
			// Filtered by month.
			value: (row) => intl.date(row.endedAt, 'month')
		},
		{
			id: 'players',
			label: t('history.players'),
			wide: true,
			sortable: true,
			align: 'end',
			width: width(5),
			value: (row) => row.players
		},
		{
			id: 'days',
			label: t('history.days'),
			wide: true,
			sortable: true,
			align: 'end',
			width: width(4),
			value: (row) => row.days
		},
		{
			id: 'actions',
			label: t('history.actions'),
			hideLabel: true,
			noFilter: 'buttons',
			secondLine: true,
			align: 'end',
			alwaysShown: true,
			width: 'calc(2 * var(--tap-target))'
		}
	]);

	const NEWEST = { column: 'date', direction: 'descending' } as const;
	let sort = $state<DataSort<Column>>(NEWEST);
	const shown = $derived(
		sortRows(
			rows
				.filter((row) => (!game || row.game === game) && (!script || row.script === script))
				.sort((a, b) => b.endedAt - a.endedAt),
			sort,
			(row, column) =>
				column === 'game'
					? row.name
					: column === 'result'
						? result(row)
						: column === 'players'
							? row.players
							: column === 'days'
								? row.days
								: row.endedAt
		)
	);
	const anyLogo = $derived(shown.some((row) => row.logo));
	/** Each row names its game when the list holds more than one (Trevor, 2026-12-18). */
	const namesGame = $derived(new Set(shown.map((row) => row.game)).size > 1);

	let deleting = $state.raw<Row>();
	let deleteOpen = $state(false);
	async function confirmDelete() {
		deleteOpen = false;
		if (!deleting) return;
		try {
			if (deleting.board) await forgetGame(deleting.id);
			else forgetTableRecords([deleting.id]);
		} catch (e) {
			reportError(e, { area: 'grimoire' });
		}
		deleting = undefined;
		await refresh();
		onForget();
	}
</script>

{#snippet name(row: Row)}
	<!-- The mode in its own colour after the script's name, as in the board's corner title. -->
	<ScriptName name={row.name} logo={row.logo} logoRoom={anyLogo}
		>{#if row.mode}<span class="mode" data-testid="game-mode">{` · ${row.mode}`}</span
			>{/if}{#snippet sub()}{#if namesGame && row.board}<span>{gameName(row.game)}</span
				>{/if}{/snippet}</ScriptName
	>
{/snippet}

<section aria-label={t('history.games')}>
	<DataTable
		label={t('history.games')}
		testid="past-games"
		{columns}
		rows={shown}
		key={(row) => row.id}
		{sort}
		onSort={(column) => (sort = nextSort(sort, column, ['game', 'result']) as DataSort<Column>)}
		narrow="hide"
		rowAttrs={(row) => ({ 'data-testid': row.board ? 'board-game' : 'table-game' })}
		waiting={loaded ? undefined : t('history.loading')}
		none={{ icon: 'history', text: t('none.games') }}
	>
		{#snippet cell(row, column)}
			{#if column.id === 'game'}
				{#if row.board}
					<!-- Opens read-only, to look around; Reopen is on the board (Trevor, 2026-10-17). -->
					<a class="open" href={resolve('/game/[gameId]', { gameId: row.id })}
						>{@render name(row)}</a
					>
				{:else}
					<span class="open">{@render name(row)}</span>
				{/if}
			{:else if column.id === 'result'}
				<!-- Who won, in their team's colour (Trevor, 2026-11-01). -->
				{#if row.teams.length || row.nobody}<AlignmentPill
						alignment={row.teams.length === 1 ? row.teams[0] : undefined}
						tone={row.teams.length === 1 ? teamSide(row.game, row.teams[0]) : undefined}
						text={result(row)}
					/>{:else}{result(row)}{/if}
			{:else if column.id === 'date'}
				<span class="date">{date(row)}</span>
			{:else if column.id === 'players'}
				{intl.number(row.players)}
			{:else if column.id === 'days'}
				{row.days === undefined ? '' : intl.number(row.days)}
			{:else}
				<span class="actions">
					<!-- Export opens the board, so its picture is the board itself (2026-10-26). -->
					{#if row.board}<IconButton
							icon="download"
							label={t('history.exportEnded', { name: row.name, when: when(row) })}
							onclick={() => goto(exportHref(row.id))}
						/>{/if}
					<DeleteButton
						label={t('history.deletePlayed', { name: row.name, when: when(row) })}
						onclick={() => {
							deleting = row;
							deleteOpen = true;
						}}
					/>
				</span>
			{/if}
		{/snippet}
	</DataTable>
</section>

<ConfirmDialog
	bind:open={deleteOpen}
	title={t('history.deletePlayedTitle')}
	danger
	onConfirm={confirmDelete}
>
	<p>{t('history.deleteText')}</p>
</ConfirmDialog>

<style>
	.open {
		display: flex;
		align-items: center;
		width: 100%;
		height: 100%;
		min-width: 0;
		min-height: var(--tap-target);
		padding: var(--row-pad) 0;
		color: inherit;
		text-decoration: none;
	}
	.mode {
		color: var(--accent);
	}
	.actions {
		display: inline-flex;
		justify-content: flex-end;
	}
	@container data-table (max-width: 40rem) {
		.date {
			font-size: 0.85em;
		}
	}
</style>
