<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	/**
	 * Join game's As Storyteller: the games still being played, newest first. Ended ones are in
	 * History (Trevor, 2026-10-16).
	 */
	let {
		onCount
	}: {
		/** How many games the list shows (unreadable ones too), for a Clear all in the page header. */
		onCount?: (count: number) => void;
	} = $props();
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import type { SavedGameSummary, UnreadableGame } from '#lib/core/engine/index.ts';
	import { forgetGame } from './forget-game.ts';
	import { arrivedGames } from './sync/arrived-games.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import ScriptName from '#lib/features/scripts/ScriptName.svelte';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { gameStageText, storytellerGames } from './storyteller-games.ts';
	import { gameModeName } from './game-mode-name.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	// ── Saved games ──
	let all = $state<SavedGameSummary[]>([]);
	let ended = $state<Record<string, unknown>>({});
	/** Games still being played; ended ones are in History. */
	const games = $derived(all.filter((g) => !ended[g.gameId]));
	let unreadable = $state<UnreadableGame[]>([]);
	let loaded = $state(false);
	$effect(() => {
		onCount?.(games.length + unreadable.length);
	});

	async function refresh() {
		try {
			({ all, unreadable, ended } = await storytellerGames());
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

	let deleting = $state<string>();
	let deleteOpen = $state(false);
	async function confirmDelete() {
		deleteOpen = false;
		if (!deleting) return;
		try {
			await forgetGame(deleting);
		} catch (e) {
			reportError(e, { area: 'grimoire' });
		}
		deleting = undefined;
		await refresh();
	}

	/** Deletes every game this list shows (Trevor, 2026-10-18: clear all on Resume game). */
	export async function clearAll() {
		const ids = [...games, ...unreadable].map((g) => g.gameId);
		try {
			for (const id of ids) await forgetGame(id);
		} catch (e) {
			reportError(e, { area: 'grimoire' });
		}
		await refresh();
	}

	const stageText = (game: SavedGameSummary) =>
		gameStageText(game.gameId, game.days, false, game.dayFirst);
</script>

<!-- The mode in its own colour after the script's name, as in the board's corner title. -->
{#snippet modeName(game: SavedGameSummary)}{#if gameModeName(game.gameId, game.ruleNames)}<span
			class="mode"
			data-testid="game-mode">{` · ${gameModeName(game.gameId, game.ruleNames)}`}</span
		>{/if}{/snippet}

<!-- The As Storyteller heading is SavedGamesSection's. -->
<section aria-label="Saved games">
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
						deleting = game.gameId;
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
						deleting = game.gameId;
						deleteOpen = true;
					}}
				/>
			</li>
		{/each}
	</ul>
</section>

<ConfirmDialog bind:open={deleteOpen} title="Delete this game?" danger onConfirm={confirmDelete}>
	<p>This deletes it from this device. You can’t undo this.</p>
</ConfirmDialog>

<style>
	section {
		display: grid;
		gap: var(--space-3);
		margin-bottom: var(--space-6);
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
