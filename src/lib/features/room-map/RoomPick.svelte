<script lang="ts">
	/**
	 * New game's Room: the drop-down of this device's rooms, None first, with a picture of the
	 * one picked under it (Trevor, 2026-12-23: "room map needs better showcasing"). None is drawn
	 * as an even ring, so picking a room moves nothing.
	 */
	import Select from '#lib/ui/primitives/Select.svelte';
	import { EMPTY_ROOM_MAP } from '#lib/ui/seating/room-map.ts';
	import { NEW_ROOM_SEATS, roomSeating, type Room } from '#lib/ui/seating/rooms.ts';
	import { inRoom } from '#lib/ui/seating/seat-layout.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import RoomPreview from './RoomPreview.svelte';
	import { roomName, spotsText } from './room-labels.ts';

	let {
		rooms,
		value,
		disabled,
		onChange
	}: {
		rooms: readonly Room[];
		/** The room picked, null for None. */
		value: string | null;
		disabled: boolean;
		onChange: (id: string | null) => void;
	} = $props();

	const NONE = 'none';
	const picked = $derived(rooms.find((r) => r.id === value));
</script>

<Select
	label={t('modes.newGame.room')}
	value={value ?? NONE}
	options={[
		{ value: NONE, label: t('modes.newGame.noRoom') },
		...rooms.map((r) => ({ value: r.id, label: roomName(r), description: spotsText(r) }))
	]}
	{disabled}
	onChange={(id) => onChange(id === NONE ? null : id)}
/>
{#if rooms.length}
	<div class:off={disabled}>
		<RoomPreview
			layout={inRoom(picked?.map ?? EMPTY_ROOM_MAP)}
			seating={roomSeating(picked?.seats ?? NEW_ROOM_SEATS)}
		/>
	</div>
{/if}

<style>
	.off {
		opacity: 0.5;
	}
</style>
