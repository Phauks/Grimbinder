<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	/**
	 * Join game's As Storyteller: the games still being played, newest first. With `past`, the
	 * History page (Trevor, 2026-10-16): ended games, opened read-only to look around
	 * (Trevor, 2026-10-17); the board can reopen one.
	 */
	let {
		past: words,
		game,
		onCount
	}: {
		/**
		 * Lists the ended games, with what names their games and teams (`history-games.ts`). History
		 * gives it, as it loads every game the app has, which Home and Join game don't need.
		 */
		past?: typeof import('#lib/features/history/history-games.ts');
		/** History's Game drop-down: only this game's ended games; every game when left out. */
		game?: string;
		/** How many games the list shows (unreadable ones too), for a Clear all in the page header. */
		onCount?: (count: number) => void;
	} = $props();
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { SavedGameSummary, UnreadableGame } from '#lib/core/engine/index.ts';
	import { exportHref } from '#lib/features/history/export-hash.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { forgetGame } from './forget-game.ts';
	import { arrivedGames } from './sync/arrived-games.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import ScriptName from '#lib/features/scripts/ScriptName.svelte';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import type { EndedGame } from '#lib/features/board/device-notes.ts';
	import { gameStageText, storytellerGames } from './storyteller-games.ts';
	import { gameModeName } from './game-mode-name.ts';
	import AlignmentPill from '#lib/features/board/AlignmentPill.svelte';
	import { forgetTableRecords, tableRecords } from '#lib/features/history/table-records.ts';
	import type { GameRecord } from '#lib/core/stats/index.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';

	// ── Saved games ──
	let all = $state<SavedGameSummary[]>([]);
	let ended = $state<Record<string, EndedGame>>({});
	/** Games still being played; ended ones are in History (Trevor, 2026-10-16). */
	const games = $derived(all.filter((g) => !ended[g.gameId]));
	const allPast = $derived(
		all
			.filter((g) => ended[g.gameId])
			.sort((a, b) => ended[b.gameId].endedAt - ended[a.gameId].endedAt)
	);
	/**
	 * The games played without a board (word, table and election games) beside the board's,
	 * newest first (Trevor, 2026-12-18). They keep only their record, so they can't be opened.
	 */
	let tables = $state.raw<GameRecord[]>([]);
	const ofGame = (id: string) => !game || id === game;
	const past = $derived(allPast.filter((g) => ofGame(g.game)));
	type PastRow =
		| { kind: 'board'; saved: SavedGameSummary; endedAt: number }
		| { kind: 'table'; record: GameRecord; endedAt: number };
	const pastRows = $derived(
		[
			...past.map((saved): PastRow => ({
				kind: 'board',
				saved,
				endedAt: ended[saved.gameId].endedAt
			})),
			...tables
				.filter((r) => ofGame(r.game))
				.map((record): PastRow => ({ kind: 'table', record, endedAt: record.endedAt }))
		].sort((a, b) => b.endedAt - a.endedAt)
	);
	/** Each row names its game when the list holds more than one (Trevor, 2026-12-18). */
	const namesGame = $derived(
		new Set(pastRows.map((row) => (row.kind === 'board' ? row.saved.game : row.record.game))).size >
			1
	);
	let unreadable = $state<UnreadableGame[]>([]);
	let loaded = $state(false);
	$effect(() => {
		onCount?.(words ? pastRows.length : games.length + unreadable.length);
	});

	async function refresh() {
		try {
			({ all, unreadable, ended } = await storytellerGames());
			if (words) tables = tableRecords();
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

	const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

	/** The board game, or the record of a game without one, to delete. */
	let deleting = $state<{ kind: 'board' | 'table'; id: string } | undefined>();
	let deleteOpen = $state(false);
	async function confirmDelete() {
		deleteOpen = false;
		if (!deleting) return;
		try {
			if (deleting.kind === 'table') forgetTableRecords([deleting.id]);
			else await forget(deleting.id);
		} catch (e) {
			reportError(e, { area: 'grimoire' });
		}
		deleting = undefined;
		await refresh();
	}

	const forget = forgetGame;

	/** Deletes every game this list shows (Trevor, 2026-10-18: clear all on Resume game). */
	export async function clearAll() {
		const ids = words
			? past.map((g) => g.gameId)
			: [...games.map((g) => g.gameId), ...unreadable.map((g) => g.gameId)];
		try {
			if (words)
				forgetTableRecords(pastRows.flatMap((r) => (r.kind === 'table' ? [r.record.gameId] : [])));
			for (const id of ids) await forget(id);
		} catch (e) {
			reportError(e, { area: 'grimoire' });
		}
		await refresh();
	}

	const stageText = (game: SavedGameSummary) =>
		gameStageText(game.gameId, game.days, !!ended[game.gameId], game.dayFirst);
</script>

<!-- The mode in its own colour after the script's name, as in the board's corner title. -->
{#snippet modeName(game: SavedGameSummary)}{#if gameModeName(game.gameId, game.ruleNames)}<span
			class="mode"
			data-testid="game-mode">{` · ${gameModeName(game.gameId, game.ruleNames)}`}</span
		>{/if}{/snippet}

<!-- Join game's As Storyteller heading is SavedGamesSection's; History keeps its own "Games" heading. -->
{#if !words}<section aria-label="Saved games">
		{#if loaded && games.length === 0 && unreadable.length === 0}
			<NoneState icon="grimoire" text={t('none.games')} />
		{/if}
		<ul class="games">
			{#each games as game (game.gameId)}
				<li>
					<a class="open" href={resolve('/game/[gameId]', { gameId: game.gameId })}>
						<!-- An alternative mode is named beside the script (Trevor, 2026-10-18). -->
						<ScriptName name={game.scriptName} logo={game.scriptLogo}
							>{@render modeName(game)}{#snippet sub()}{stageText(game)} · {game.seatCount} seats · {when.format(
									game.savedAt
								)}{/snippet}</ScriptName
						>
					</a>
					<DeleteButton
						label={`Delete ${game.scriptName ?? 'game'} saved ${when.format(game.savedAt)}`}
						onclick={() => {
							deleting = { kind: 'board', id: game.gameId };
							deleteOpen = true;
						}}
					/>
				</li>
			{/each}
			{#each unreadable as game (game.gameId)}
				<li>
					<span class="open" aria-disabled="true">
						<ScriptName name="Unreadable game"
							>{#snippet sub()}{game.problem === 'too-new'
									? 'Saved by a newer version: refresh to update'
									: game.game
										? t('common.gameMissingGameShort', { game: game.game })
										: "This game can't be opened"}{/snippet}</ScriptName
						>
					</span>
					<DeleteButton
						label="Delete unreadable game"
						onclick={() => {
							deleting = { kind: 'board', id: game.gameId };
							deleteOpen = true;
						}}
					/>
				</li>
			{/each}
		</ul>
	</section>
{:else}{@const names = words}
	<!-- Who won, in their team's colour (Trevor, 2026-11-01). -->
	<!-- The winning team in its game's own words (Trevor, 2026-12-18): Villagers won, Evil won. -->
	{#snippet winnerText(saved: SavedGameSummary)}{@render wonBy(
			saved.game,
			ended[saved.gameId]?.winner
		)}{/snippet}
	{#snippet wonBy(id: string, winner: string | undefined)}{#if winner}<AlignmentPill
				alignment={winner}
				tone={names.teamSide(id, winner)}
				text={t('history.teamWon', { team: names.teamName(id, winner) })}
			/>{:else}{t('history.noWinner')}{/if}{/snippet}

	<!-- A game without a board: its team, the sides that won together, or no one. -->
	{#snippet tableWon(record: GameRecord)}{@const teams =
			names.winningTeams(record)}{#if teams.length === 1}{@render wonBy(
				record.game,
				teams[0]
			)}{:else if teams.length > 1}<AlignmentPill
				alignment={undefined}
				text={t('history.teamWon', {
					team: intl.list(teams.map((team) => names.teamName(record.game, team)))
				})}
			/>{:else if record.winners}<AlignmentPill
				alignment={undefined}
				text={t('history.nobodyWon')}
			/>{:else}{t('history.noWinner')}{/if}{/snippet}

	<section aria-labelledby="past-games">
		<h2 id="past-games">Games</h2>
		{#if loaded && pastRows.length === 0}
			<NoneState icon="history" text={t('none.games')} />
		{/if}
		<ul class="games">
			{#each pastRows as row (row.kind === 'board' ? row.saved.gameId : row.record.gameId)}
				{#if row.kind === 'board'}
					{@const game = row.saved}
					<li>
						<!-- Opens read-only, to look around; Reopen is on the board (Trevor, 2026-10-17). -->
						<a class="open" href={resolve('/game/[gameId]', { gameId: game.gameId })}>
							<ScriptName name={game.scriptName} logo={game.scriptLogo}
								>{@render modeName(
									game
								)}{#snippet sub()}<!-- One line of text, the pill in it. --><span
										>{#if namesGame}{names.gameName(game.game)} ·
										{/if}{@render winnerText(game)} · {stageText(game)} · {when.format(
											ended[game.gameId].endedAt
										)}</span
									>{/snippet}</ScriptName
							>
						</a>
						<!-- Export opens the board, so its picture is the board itself (Trevor, 2026-10-26). -->
						<IconButton
							icon="download"
							label={`Export ${game.scriptName ?? 'game'} ended ${when.format(ended[game.gameId].endedAt)}`}
							onclick={() => goto(exportHref(game.gameId))}
						/>
						<DeleteButton
							label={`Delete ${game.scriptName ?? 'game'} ended ${when.format(ended[game.gameId].endedAt)}`}
							onclick={() => {
								deleting = { kind: 'board', id: game.gameId };
								deleteOpen = true;
							}}
						/>
					</li>
				{:else}
					{@const record = row.record}
					<!-- Kept only as its record: nothing to open or export (Trevor, 2026-12-18). -->
					<li data-testid="table-game">
						<span class="open">
							<ScriptName name={names.gameName(record.game)}
								>{#snippet sub()}<span
										>{@render tableWon(record)} · {when.format(record.endedAt)}</span
									>{/snippet}</ScriptName
							>
						</span>
						<DeleteButton
							label={`Delete ${names.gameName(record.game)} ended ${when.format(record.endedAt)}`}
							onclick={() => {
								deleting = { kind: 'table', id: record.gameId };
								deleteOpen = true;
							}}
						/>
					</li>
				{/if}
			{/each}
		</ul>
	</section>{/if}

<ConfirmDialog bind:open={deleteOpen} title="Delete this game?" danger onConfirm={confirmDelete}>
	<p>It is removed from this device and cannot be brought back.</p>
</ConfirmDialog>

<style>
	section {
		display: grid;
		gap: var(--space-3);
		margin-bottom: var(--space-6);
	}
	h2 {
		margin: 0;
		font-size: 1.3rem;
	}
	.games {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.games li {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
	}
	.open {
		flex: 1;
		display: flex;
		align-items: center;
		min-width: 0;
		min-height: var(--tap-target);
		padding: var(--space-2) var(--space-3);
		color: inherit;
		text-decoration: none;
	}
	a.open:hover {
		background: var(--surface-selected);
		border-radius: var(--radius-md);
	}
	/* The mode in its own colour, as in the board's corner title. */
	.mode {
		color: var(--accent);
	}
</style>
