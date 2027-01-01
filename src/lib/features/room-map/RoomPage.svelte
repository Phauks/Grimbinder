<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { Room } from '#lib/ui/seating/rooms.ts';
	import { rooms } from '#lib/features/board/device-notes.ts';
	import { roomName } from './room-labels.ts';
	import RoomMapEditor from './RoomMapEditor.svelte';

	/**
	 * One room's page, opened from its card on the Rooms page (Trevor, 2026-12-19, option B):
	 * the room's editor, the way back to Rooms on its bar's path (no Back button), and
	 * Duplicate and Delete at the end of it. Every change is kept on this device as it is made.
	 */
	let { id }: { id: string } = $props();

	// svelte-ignore state_referenced_locally
	let room = $state.raw<Room | undefined>(rooms.get(id));
	let deleting = $state(false);
	const title = $derived(room ? roomName(room) : t('room.rooms.unnamed'));

	function change(next: Room) {
		room = next;
		rooms.save(next);
	}

	function duplicate() {
		if (!room) return;
		const copy = rooms.add(t('room.rooms.copyName', { name: title }), room.map, room.seats);
		void goto(resolve('/spaces/[id]', { id: copy.id }));
	}

	function remove() {
		if (!room) return;
		rooms.remove(room.id);
		void goto(resolve('/spaces'));
	}
</script>

<Page
	crumbs={[{ label: t('room.rooms.title'), href: resolve('/spaces'), wayBack: true }]}
	{title}
	wide
	fill
	full={!!room}
	more={[
		{
			value: 'delete',
			label: t('room.rooms.delete'),
			icon: 'remove',
			danger: true,
			disabled: !room,
			onSelect: () => (deleting = true)
		}
	]}
>
	{#snippet actions()}
		<IconButton
			icon="copy"
			label={t('room.rooms.duplicate')}
			disabled={!room}
			onclick={duplicate}
		/>
	{/snippet}
	{#if room}
		{#key room.id}
			<RoomMapEditor {room} onchange={change} />
		{/key}
	{:else}
		<NoneState icon="roomMap" text={t('none.rooms')} />
	{/if}
</Page>

<ConfirmDialog
	bind:open={deleting}
	title={t('room.rooms.deleteTitle', { name: title })}
	description={t('room.rooms.deleteBody')}
	danger
	onConfirm={remove}
/>
