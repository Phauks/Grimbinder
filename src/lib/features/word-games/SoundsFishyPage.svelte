<script lang="ts">
	import type {
		SoundsFishySeatView,
		SoundsFishyTableView
	} from '#lib/core/word-games/sounds-fishy-party.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { soundsFishy } from './sounds-fishy-game.svelte.ts';
	import SoundsFishyPlay from './SoundsFishyPlay.svelte';
	import SoundsFishyRoomPlay from './SoundsFishyRoomPlay.svelte';
	import SoundsFishySetup from './SoundsFishySetup.svelte';
	import WordGamePage from './WordGamePage.svelte';

	/** Sounds Fishy's own screen, however it is played. */
</script>

<WordGamePage id="sounds-fishy" title={t('word-games.sounds-fishy')} store={soundsFishy}>
	{#snippet setup(room)}<SoundsFishySetup {room} />{/snippet}
	{#snippet one()}<SoundsFishyPlay />{/snippet}
	{#snippet play(
		room: PartyRoom<SoundsFishyTableView, SoundsFishySeatView>,
		table: SoundsFishyTableView
	)}
		<SoundsFishyRoomPlay {room} {table} />
	{/snippet}
</WordGamePage>
