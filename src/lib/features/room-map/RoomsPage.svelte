<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import {
		EMPTY_ROOM_MAP,
		ROOM_TEMPLATES,
		roomFrom,
		type RoomTemplate
	} from '#lib/ui/seating/room-map.ts';
	import { templateName } from '#lib/ui/seating/room-templates.ts';
	import {
		MAX_ROOM_SEATS,
		MIN_ROOM_SEATS,
		NEW_ROOM_SEATS,
		roomSeating,
		type Room
	} from '#lib/ui/seating/rooms.ts';
	import { inRoom } from '#lib/ui/seating/seat-layout.ts';
	import { rooms } from '#lib/features/board/device-notes.ts';
	import { blockersText, layoutRoomName, newRoomName, roomName, spotsText } from './room-labels.ts';
	import RoomPreview from './RoomPreview.svelte';

	/**
	 * The Rooms page under Create (Trevor, 2026-12-19: "room map needs to allow building and
	 * configuring multiple rooms", option B): a card for each room built on this device, its map
	 * drawn small with its counts, opening that room's page. Under them, New room: the ready-made
	 * layouts (Trevor, 2026-12-25, "B: On the Rooms page itself") drawn for the number of seats
	 * chosen, and an empty room. Choosing one makes the room and opens it.
	 */
	let list = $state.raw<readonly Room[]>([]);
	onMount(() => {
		list = rooms.read().rooms;
	});
	let seats = $state(NEW_ROOM_SEATS);
	const seatsLabel = $props.id();

	function newRoom(template?: RoomTemplate) {
		const kept = rooms.read();
		const room = template
			? rooms.add(layoutRoomName(kept, template), roomFrom(template), seats)
			: rooms.add(newRoomName(kept), EMPTY_ROOM_MAP, seats);
		void goto(resolve('/room-map/[id]', { id: room.id }));
	}
</script>

{#if list.length}
	<PageSection title={t('room.rooms.yours')}>
		<div class="rooms" data-testid="rooms">
			{#each list as room (room.id)}
				<a class="room" href={resolve('/room-map/[id]', { id: room.id })} data-testid="room-card">
					<RoomPreview layout={inRoom(room.map)} seating={roomSeating(room.seats)} />
					<span class="name">{roomName(room)}</span>
					<span class="counts">{spotsText(room)} · {blockersText(room)}</span>
				</a>
			{/each}
		</div>
	</PageSection>
{/if}
<PageSection title={t('room.rooms.new')}>
	{#snippet aside()}
		<div class="seats">
			<span id={seatsLabel}>{t('room.map.seats')}</span>
			<NumberSelect
				label={t('room.map.seats')}
				labelledBy={seatsLabel}
				value={seats}
				min={MIN_ROOM_SEATS}
				max={MAX_ROOM_SEATS}
				onchange={(n) => (seats = n)}
			/>
		</div>
	{/snippet}
	<div class="rooms layouts" data-testid="room-layouts">
		{#each ROOM_TEMPLATES as template (template)}
			<button type="button" class="room" onclick={() => newRoom(template)}>
				<RoomPreview layout={inRoom(roomFrom(template))} seating={roomSeating(seats)} />
				<span class="name">{templateName(template)}</span>
			</button>
		{/each}
		<button type="button" class="room" onclick={() => newRoom()}>
			<span class="blank"><Icon name="add" /></span>
			<span class="name">{t('room.rooms.empty')}</span>
		</button>
	</div>
</PageSection>

<style>
	.rooms {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(var(--u) * 18)), 1fr));
		gap: var(--space-3);
		align-content: start;
	}
	/* Eight in all: two across on a phone, four on anything wider. */
	.layouts {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	@media (min-width: 700px) {
		.layouts {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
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
	/* As big as a room's picture. */
	.blank {
		display: grid;
		place-items: center;
		aspect-ratio: 16 / 10;
		border: 0.1rem dashed var(--border);
		border-radius: var(--radius-md);
		font-size: 1.6em;
	}
	.seats {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
</style>
