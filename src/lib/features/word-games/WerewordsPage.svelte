<script lang="ts">
	import type {
		WerewordsSeatView,
		WerewordsTableView
	} from '#lib/core/word-games/werewords-party.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { werewords } from './werewords-game.svelte.ts';
	import WerewordsPlay from './WerewordsPlay.svelte';
	import WerewordsRoomPlay from './WerewordsRoomPlay.svelte';
	import WerewordsSetup from './WerewordsSetup.svelte';
	import WordGamePage from './WordGamePage.svelte';

	/** Werewords's own screen, however it is played. */
</script>

<WordGamePage id="werewords" title={t('word-games.werewords')} store={werewords}>
	{#snippet setup(room)}<WerewordsSetup {room} />{/snippet}
	{#snippet one()}<WerewordsPlay />{/snippet}
	{#snippet play(room: PartyRoom<WerewordsTableView, WerewordsSeatView>, table: WerewordsTableView)}
		<WerewordsRoomPlay {room} {table} />
	{/snippet}
</WordGamePage>
