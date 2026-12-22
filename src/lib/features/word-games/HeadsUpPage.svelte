<script lang="ts">
	import type { HeadsUpSeatView, HeadsUpTableView } from '#lib/core/word-games/heads-up-party.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { headsUp } from './heads-up-game.svelte.ts';
	import HeadsUpPlay from './HeadsUpPlay.svelte';
	import HeadsUpRoomPlay from './HeadsUpRoomPlay.svelte';
	import HeadsUpSetup from './HeadsUpSetup.svelte';
	import WordGamePage from './WordGamePage.svelte';

	/** Heads Up!'s own screen, however it is played. */
</script>

<WordGamePage id="heads-up" title={t('word-games.heads-up')} store={headsUp}>
	{#snippet setup(room)}<HeadsUpSetup {room} />{/snippet}
	{#snippet one()}<HeadsUpPlay />{/snippet}
	{#snippet play(room: PartyRoom<HeadsUpTableView, HeadsUpSeatView>, table: HeadsUpTableView)}
		<HeadsUpRoomPlay {room} {table} />
	{/snippet}
</WordGamePage>
