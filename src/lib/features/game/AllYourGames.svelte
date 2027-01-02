<script lang="ts">
	import { recentPreviews } from '#lib/features/room/recent-previews.svelte.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import ScriptName from '#lib/features/scripts/ScriptName.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { forgetGame } from './forget-game.ts';
	import { gameModeName } from './game-mode-name.ts';
	import { lastGame, lastGameId, type LastGame } from './last-game.svelte.ts';
	import RemoveGame from './RemoveGame.svelte';
	import YourGameRow from './YourGameRow.svelte';

	/**
	 * Every game this device can go back to, newest first, each with what takes it off the device
	 * (Your games' See all). Saved games it can't read are last, to delete; finished ones are in
	 * History (Trevor, 2026-10-16). Delete all clears only the games it is storytelling (Trevor,
	 * 2026-10-18).
	 */
	let { open = $bindable(false) }: { open?: boolean } = $props();

	const previews = recentPreviews(() =>
		(lastGame.all ?? []).flatMap((game) => (game.kind === 'room' ? [game.code] : []))
	);
	/** A room found closed leaves the list at once; what happened in it is in History. */
	const games = $derived(
		(lastGame.all ?? []).filter((g) => g.kind !== 'room' || previews.of(g.code) !== null)
	);
	const unreadable = $derived(lastGame.unreadable);
	const saved = $derived([
		...games.flatMap((game) => (game.kind === 'storyteller' ? [game.gameId] : [])),
		...unreadable.map((game) => game.gameId)
	]);

	let removing = $state<RemoveGame>();
	const nameOf = (game: LastGame) =>
		(game.kind === 'room' && previews.of(game.code)?.name) ||
		(game.kind === 'local' ? game.game.script.name : game.name) ||
		t('room.noGameYet');
	const mode = (game: LastGame) =>
		game.kind === 'storyteller' ? gameModeName(game.gameId, game.ruleNames) : undefined;

	/** Saved games to delete once confirmed: one that can't be read, or all of them. */
	let clearing = $state.raw<readonly string[]>([]);
	let clearOpen = $state(false);
	function askClear(ids: readonly string[]) {
		clearing = ids;
		clearOpen = true;
	}
	async function clear() {
		try {
			for (const id of clearing) await forgetGame(id);
		} catch (e) {
			reportError(e, { area: 'grimoire' });
		}
		await lastGame.refresh();
	}
</script>

<BottomSheet bind:open title={t('shell.home.yourGames')}>
	{#snippet actions()}
		<DeleteButton
			label={t('shell.allGames.clear')}
			disabled={!saved.length}
			onclick={() => askClear(saved)}
		/>
	{/snippet}
	{#if games.length || unreadable.length}
		<ul data-testid="all-games">
			{#each games as game (lastGameId(game))}
				<li>
					<YourGameRow
						{game}
						room={game.kind === 'room' ? previews.of(game.code) : undefined}
						mode={mode(game)}
					/>
					{#if game.kind === 'room'}
						<IconButton
							icon="leave"
							label={t('shell.allGames.leave', { name: nameOf(game) })}
							onclick={() => removing?.ask(game)}
						/>
					{:else}
						<DeleteButton
							label={t('shell.allGames.delete', { name: nameOf(game) })}
							onclick={() => removing?.ask(game)}
						/>
					{/if}
				</li>
			{/each}
			{#each unreadable as game (game.gameId)}
				<li>
					<div class="unreadable">
						<ScriptName name={t('shell.allGames.unreadable')} logoRoom={false}
							>{#snippet sub()}{game.problem === 'too-new'
									? t('shell.allGames.tooNew')
									: game.game
										? t('common.gameMissingGameShort', { game: game.game })
										: t('shell.allGames.cantOpen')}{/snippet}</ScriptName
						>
					</div>
					<DeleteButton
						label={t('shell.allGames.deleteUnreadable')}
						onclick={() => askClear([game.gameId])}
					/>
				</li>
			{/each}
		</ul>
	{:else if lastGame.all}
		<NoneState icon="grimoire" text={t('none.games')} />
	{/if}
</BottomSheet>

<RemoveGame bind:this={removing} />
<ConfirmDialog
	bind:open={clearOpen}
	title={t('shell.allGames.clearTitle', { count: clearing.length })}
	danger
	onConfirm={() => void clear()}
>
	<p>{t('shell.allGames.clearBody')}</p>
</ConfirmDialog>

<style>
	ul {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0 0 var(--space-2);
		list-style: none;
	}
	li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-1);
	}
	.unreadable {
		padding: var(--space-2) var(--space-3);
	}
</style>
