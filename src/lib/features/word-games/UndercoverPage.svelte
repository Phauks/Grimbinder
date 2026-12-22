<script lang="ts">
	import type {
		UndercoverSeatView,
		UndercoverTableView
	} from '#lib/core/word-games/undercover-party.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { undercover } from './undercover-game.svelte.ts';
	import UndercoverPlay from './UndercoverPlay.svelte';
	import UndercoverRoomPlay from './UndercoverRoomPlay.svelte';
	import UndercoverSetup from './UndercoverSetup.svelte';
	import WordGamePage from './WordGamePage.svelte';

	/** Undercover's own screen, however it is played. */
</script>

<WordGamePage id="undercover" title={t('word-games.undercover')} store={undercover}>
	{#snippet setup(room)}<UndercoverSetup {room} />{/snippet}
	{#snippet one()}<UndercoverPlay />{/snippet}
	{#snippet play(
		room: PartyRoom<UndercoverTableView, UndercoverSeatView>,
		table: UndercoverTableView
	)}
		<UndercoverRoomPlay {room} {table} />
	{/snippet}
</WordGamePage>
