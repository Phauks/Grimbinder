<script lang="ts">
	import type { ImposterSeatView, ImposterTableView } from '#lib/core/word-games/imposter-party.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { imposter } from './imposter-game.svelte.ts';
	import ImposterPlay from './ImposterPlay.svelte';
	import ImposterRoomPlay from './ImposterRoomPlay.svelte';
	import ImposterSetup from './ImposterSetup.svelte';
	import WordGamePage from './WordGamePage.svelte';

	/** Imposter's own screen, however it is played. */
</script>

<WordGamePage id="imposter" title={t('word-games.imposter')} store={imposter}>
	{#snippet setup(room)}<ImposterSetup {room} />{/snippet}
	{#snippet one()}<ImposterPlay />{/snippet}
	{#snippet play(room: PartyRoom<ImposterTableView, ImposterSeatView>, table: ImposterTableView)}
		<ImposterRoomPlay {room} {table} />
	{/snippet}
</WordGamePage>
