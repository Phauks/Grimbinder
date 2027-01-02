<script lang="ts">
	/**
	 * History's Games tab as a player (Trevor, 2026-12-23 and 2026-12-28): each finished game
	 * they played in, with the character they were and whether they won. A game opens to its
	 * story.
	 */
	import AlignmentPill from '#lib/features/board/AlignmentPill.svelte';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { loadOfficialData, officialData } from '#lib/features/characters/game-data.svelte.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import ScriptName from '#lib/features/scripts/ScriptName.svelte';
	import type { PlayedGame } from '#lib/core/protocol/history/played-game.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import DataTable, { type DataSort } from '#lib/ui/table/DataTable.svelte';
	import type { DataColumn } from '#lib/ui/table/data-column.ts';
	import { ALL_GAMES, gameName, teamName, teamSide } from './history-games.ts';
	import { forgetPlayed } from './played-games.ts';
	import { decided, won } from './played-result.ts';
	import PlayedStoryDialog from './PlayedStoryDialog.svelte';
	import { nextSort, sortRows } from './stat-rows.ts';

	interface Props {
		games: readonly PlayedGame[];
		/** The Game drop-down's choice. */
		game: string;
		/** A game was deleted. */
		onForget: () => void;
	}
	let { games, game, onForget }: Props = $props();

	$effect(() => void loadOfficialData().catch((e: unknown) => reportError(e, { area: 'history' })));
	const characters = $derived(
		new Map(officialData.current?.characters.map((c) => [c.id as string, c]) ?? [])
	);

	const name = (played: PlayedGame) => played.script ?? gameName(played.game);
	const result = (played: PlayedGame) =>
		decided(played)
			? t(won(played) ? 'history.youWon' : 'history.youLost')
			: played.winner
				? t('history.teamWon', { team: teamName(played.game, played.winner) })
				: t('history.noWinner');
	const characterName = (played: PlayedGame) =>
		played.me.characterId ? characters.get(played.me.characterId)?.name : undefined;

	type Column = 'game' | 'character' | 'result' | 'date' | 'storyteller' | 'days' | 'actions';
	const width = (u: number, share = 1) => `minmax(calc(${u} * var(--u)), ${share}fr)`;
	const columns = $derived<DataColumn<Column, PlayedGame>[]>([
		{
			id: 'game',
			label: t('history.game'),
			rowHeader: true,
			flush: true,
			sortable: true,
			width: width(9, 2),
			value: name
		},
		{
			id: 'character',
			label: t('history.character'),
			wide: true,
			sortable: true,
			width: width(7, 1.5),
			value: characterName
		},
		{
			id: 'result',
			label: t('history.result'),
			secondLine: true,
			sortable: true,
			width: width(5),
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
			value: (played) => intl.date(played.endedAt, 'month')
		},
		{
			id: 'storyteller',
			label: t('history.storyteller'),
			wide: true,
			sortable: true,
			width: width(6),
			value: (played) => played.storyteller
		},
		{
			id: 'days',
			label: t('history.days'),
			wide: true,
			wider: true,
			sortable: true,
			align: 'end',
			width: width(4),
			value: (played) => played.day
		},
		{
			id: 'actions',
			label: t('history.actions'),
			hideLabel: true,
			noFilter: 'buttons',
			secondLine: true,
			align: 'end',
			alwaysShown: true,
			width: 'var(--tap-target)'
		}
	]);

	const NEWEST = { column: 'date', direction: 'descending' } as const;
	let sort = $state<DataSort<Column>>(NEWEST);
	const shown = $derived(
		sortRows(
			games
				.filter((g) => game === ALL_GAMES || g.game === game)
				.sort((a, b) => b.endedAt - a.endedAt),
			sort,
			(played, column) =>
				column === 'game'
					? name(played)
					: column === 'character'
						? characterName(played)
						: column === 'result'
							? result(played)
							: column === 'storyteller'
								? played.storyteller
								: column === 'days'
									? played.day
									: played.endedAt
		)
	);
	const anyLogo = $derived(shown.some((g) => g.logo));
	const namesGame = $derived(new Set(shown.map((g) => g.game)).size > 1);
	const when = (played: PlayedGame) => intl.date(played.endedAt, 'dayTime');

	let opened = $state.raw<PlayedGame>();
	let open = $state(false);
	let deleting = $state.raw<PlayedGame>();
	let deleteOpen = $state(false);
	async function confirmDelete() {
		deleteOpen = false;
		if (deleting) await forgetPlayed(deleting.gameId);
		deleting = undefined;
		onForget();
	}
</script>

{#snippet badge(played: PlayedGame)}
	{#if played.me.characterId}<CharacterPiece
			template="badge"
			characterId={played.me.characterId}
			character={characters.get(played.me.characterId)}
			alignment={played.me.alignment}
			interactive={false}
		/>{/if}
{/snippet}

<section aria-label={t('history.games')}>
	<DataTable
		label={t('history.games')}
		testid="played-games"
		{columns}
		rows={shown}
		key={(played) => played.gameId}
		{sort}
		onSort={(column) =>
			(sort = nextSort(sort, column, [
				'game',
				'character',
				'result',
				'storyteller'
			]) as DataSort<Column>)}
		narrow="hide"
		rowAttrs={() => ({ 'data-testid': 'played-game' })}
		none={{ icon: 'history', text: t('none.games') }}
	>
		{#snippet cell(played, column)}
			{#if column.id === 'game'}
				<button
					type="button"
					class="open"
					onclick={() => {
						opened = played;
						open = true;
					}}
				>
					<ScriptName name={name(played)} logo={played.logo} logoRoom={anyLogo}
						>{#snippet sub()}{#if namesGame && played.script}<span>{gameName(played.game)}</span
								>{/if}<!-- A narrow table has no Character column: it goes under the name. --><span
								class="narrow-only">{@render badge(played)}</span
							>{/snippet}</ScriptName
					>
				</button>
			{:else if column.id === 'character'}
				{@render badge(played)}
			{:else if column.id === 'result'}
				{#if decided(played)}<b>{result(played)}</b>{:else if played.winner}<AlignmentPill
						alignment={played.winner}
						tone={teamSide(played.game, played.winner)}
						text={result(played)}
					/>{:else}{result(played)}{/if}
			{:else if column.id === 'date'}
				<span class="date">{intl.date(played.endedAt)}</span>
			{:else if column.id === 'storyteller'}
				{played.storyteller ?? ''}
			{:else if column.id === 'days'}
				{played.day ? intl.number(played.day) : ''}
			{:else}
				<DeleteButton
					label={t('history.deletePlayed', { name: name(played), when: when(played) })}
					onclick={() => {
						deleting = played;
						deleteOpen = true;
					}}
				/>
			{/if}
		{/snippet}
	</DataTable>
</section>

{#if opened}<PlayedStoryDialog bind:open played={opened} />{/if}
<ConfirmDialog
	bind:open={deleteOpen}
	title={t('history.deletePlayedTitle')}
	danger
	onConfirm={confirmDelete}
/>

<style>
	.open {
		display: flex;
		align-items: center;
		width: 100%;
		height: 100%;
		min-width: 0;
		min-height: var(--tap-target);
		padding: var(--row-pad) 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.narrow-only {
		display: none;
	}
	@container data-table (max-width: 40rem) {
		.narrow-only {
			display: block;
		}
		.date {
			font-size: 0.85em;
		}
	}
</style>
