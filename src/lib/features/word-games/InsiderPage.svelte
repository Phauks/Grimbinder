<script lang="ts">
	import type { InsiderSeatView, InsiderTableView } from '#lib/core/word-games/insider-party.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { insider } from './insider-game.svelte.ts';
	import InsiderPlay from './InsiderPlay.svelte';
	import InsiderRoomPlay from './InsiderRoomPlay.svelte';
	import InsiderSetup from './InsiderSetup.svelte';
	import WordGamePage from './WordGamePage.svelte';

	/** Insider's own screen, however it is played. */
</script>

<WordGamePage id="insider" title={t('word-games.insider')} store={insider}>
	{#snippet setup(room)}<InsiderSetup {room} />{/snippet}
	{#snippet one()}<InsiderPlay />{/snippet}
	{#snippet play(room: PartyRoom<InsiderTableView, InsiderSeatView>, table: InsiderTableView)}
		<InsiderRoomPlay {room} {table} />
	{/snippet}
</WordGamePage>
