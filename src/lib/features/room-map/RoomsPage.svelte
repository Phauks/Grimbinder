<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { roomSeating, type Room } from '#lib/ui/seating/rooms.ts';
	import { inRoom } from '#lib/ui/seating/seat-layout.ts';
	import { rooms } from '#lib/features/board/device-notes.ts';
	import { blockersText, newRoomName, roomName, spotsText } from './room-labels.ts';
	import RoomPreview from './RoomPreview.svelte';

	/**
	 * The Rooms page under Create (Trevor, 2026-12-19: "room map needs to allow building and
	 * configuring multiple rooms", option B): a card for each room built on this device, its
	 * map drawn small with its counts, and New room. A card opens that room's page.
	 */
	let list = $state.raw<readonly Room[]>([]);
	onMount(() => {
		list = rooms.read().rooms;
	});

	function newRoom() {
		const room = rooms.add(newRoomName(rooms.read()));
		void goto(resolve('/room-map/[id]', { id: room.id }));
	}
</script>

<div class="rooms" data-testid="rooms">
	{#each list as room (room.id)}
		<a class="room" href={resolve('/room-map/[id]', { id: room.id })} data-testid="room-card">
			<RoomPreview layout={inRoom(room.map)} seating={roomSeating(room.seats)} />
			<span class="name">{roomName(room)}</span>
			<span class="counts">{spotsText(room)} · {blockersText(room)}</span>
		</a>
	{/each}
	<button type="button" class="room new" onclick={newRoom}>
		<span class="plus"><Icon name="add" /></span>
		<span class="name">{t('room.rooms.new')}</span>
	</button>
</div>

<style>
	.rooms {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(var(--u) * 18)), 1fr));
		gap: var(--space-3);
		align-content: start;
	}
	.room {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		min-height: var(--tap-target);
		padding: var(--space-2);
		border: var(--card-border);
		border-radius: var(--card-radius);
		background: var(--card-background);
		color: inherit;
		font: inherit;
		text-align: start;
		text-decoration: none;
		cursor: pointer;
	}
	.room:hover {
		border-color: var(--accent);
	}
	.name {
		font-weight: 600;
	}
	.counts {
		color: var(--on-surface-muted);
		font-size: 0.85em;
	}
	.new {
		align-items: center;
		justify-content: center;
		border: 0.1rem dashed var(--border);
		min-height: calc(var(--u) * 12);
	}
	.plus {
		font-size: 2em;
	}
</style>
