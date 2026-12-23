<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import RoomPreview from '#lib/features/room-map/RoomPreview.svelte';
	import { roomName } from '#lib/features/room-map/room-labels.ts';
	import { rooms } from '#lib/features/board/device-notes.ts';
	import { isEmptyMap } from '#lib/ui/seating/room-map.ts';
	import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';

	/**
	 * Session's Room map (Trevor, 2026-12-23: "room map needs better showcasing ... it is more
	 * reflective of in-person stuff"): the room as it is now, the room this game is played in,
	 * and Edit map, which arranges it on the board.
	 */
	let { grimoire, onEdit }: { grimoire: Grimoire; onEdit: () => void } = $props();

	const NONE = 'none';
	/** Read again after each change to the board's map, which is kept in its room. */
	const list = $derived.by(() => {
		void grimoire.layout;
		return rooms.read().rooms;
	});
	const current = $derived.by(() => {
		void grimoire.layout;
		return rooms.ofGame(grimoire.game.gameId)?.id ?? NONE;
	});
	const fresh = $derived(!list.length && isEmptyMap(grimoire.layout.map));
</script>

<div class="room-map" data-testid="pane-room-map">
	<RoomPreview layout={grimoire.layout} seating={grimoire.game.seating} />
	{#if fresh}
		<Button variant="quiet" icon="roomMap" onclick={onEdit}>{t('room.map.setUp')}</Button>
	{:else}
		<div class="under">
			<Select
				label={t('modes.newGame.room')}
				hideLabel
				value={current}
				options={[
					{ value: NONE, label: t('modes.newGame.noRoom') },
					...list.map((room) => ({ value: room.id, label: roomName(room) }))
				]}
				onChange={(id) => grimoire.useRoom(rooms.get(id))}
			/>
			<Button variant="quiet" icon="edit" onclick={onEdit}>{t('room.map.edit')}</Button>
		</div>
	{/if}
</div>

<style>
	.room-map {
		display: grid;
		gap: var(--space-2);
		padding-block-end: var(--space-3);
	}
	.under {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: var(--space-2);
	}
</style>
