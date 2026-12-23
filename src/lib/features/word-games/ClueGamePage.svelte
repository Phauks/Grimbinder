<script lang="ts">
	import { page } from '$app/state';
	import { isWordGame } from '#lib/core/word-games/rules.ts';
	import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';
	import type { ClueSeatView, ClueTableView } from '#lib/core/word-games/clues-party.ts';
	import { rulesOf, type ClueSetup as Setup } from '#lib/core/word-games/clues.ts';
	import { wordGame } from '#lib/features/modes/table-games.ts';
	import { playedOn } from '#lib/features/one-night/played-on.svelte.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import { untrack } from 'svelte';
	import { clueGame } from './clue-games.svelte.ts';
	import CluePlay from './CluePlay.svelte';
	import ClueRoomPlay from './ClueRoomPlay.svelte';
	import ClueSetup from './ClueSetup.svelte';
	import type { RoomSetup } from './room-setup.ts';
	import WordGamePage from './WordGamePage.svelte';

	/**
	 * The own screen of a secret word game played by its file (Imposter, Undercover, A Fake
	 * Artist Goes to New York, or one someone made), however it is played. A page is for one
	 * game. A game in play keeps the file it started with, so it carries on once its file is gone
	 * from the Library, and a phone in a room plays by the file the room sent.
	 */
	let { game }: { game: string } = $props();

	const store = untrack(() => clueGame(game));
	const playing = $derived(store.game && rulesOf(store.game));
	const rules = $derived(wordGame(game) ?? playing);
	/** With no copy of its file here, only a game in play or a room has anything to show. */
	const shown = $derived.by(() => {
		if (normaliseRoomCode(page.url.hash.slice(1))) return true;
		return playedOn.get(game) === 'devices' ? !!wordGame(game) : !!rules;
	});
</script>

{#if shown}
	<WordGamePage
		id={game}
		title={rules?.name ?? t('modes.game.wordGames')}
		file={isWordGame(game) ? undefined : rules}
		{store}
	>
		{#snippet setup(room?: RoomSetup<Omit<Setup, 'players'>>)}
			{#if rules}<ClueSetup {rules} {store} {room} />{/if}
		{/snippet}
		{#snippet one()}
			{#if playing}<CluePlay rules={playing} {store} />{/if}
		{/snippet}
		{#snippet play(room: PartyRoom<ClueTableView, ClueSeatView>, table: ClueTableView)}
			{@const sent = room.file && 'word' in room.file ? room.file : rules}
			{#if sent}<ClueRoomPlay rules={sent} {room} {table} />{/if}
		{/snippet}
	</WordGamePage>
{:else}
	<Page title={t('modes.game.wordGames')} gameMenu>
		<p class="line" data-testid="word-game-missing">{t('elections.missing')}</p>
	</Page>
{/if}

<style>
	.line {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
