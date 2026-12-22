<script lang="ts">
	import type { SpyfallSeatView, SpyfallTableView } from '#lib/core/word-games/spyfall-party.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { spyfall } from './spyfall-game.svelte.ts';
	import SpyfallPlay from './SpyfallPlay.svelte';
	import SpyfallRoomPlay from './SpyfallRoomPlay.svelte';
	import SpyfallSetup from './SpyfallSetup.svelte';
	import WordGamePage from './WordGamePage.svelte';

	/** Spyfall's own screen, however it is played. */
</script>

<WordGamePage id="spyfall" title={t('word-games.spyfall')} store={spyfall}>
	{#snippet setup(room)}<SpyfallSetup {room} />{/snippet}
	{#snippet one()}<SpyfallPlay />{/snippet}
	{#snippet play(room: PartyRoom<SpyfallTableView, SpyfallSeatView>, table: SpyfallTableView)}
		<SpyfallRoomPlay {room} {table} />
	{/snippet}
</WordGamePage>
