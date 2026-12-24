<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { Room } from '#lib/ui/seating/rooms.ts';
	import { rooms } from '#lib/features/board/device-notes.ts';
	import { roomName } from './room-labels.ts';
	import RoomMapEditor from './RoomMapEditor.svelte';

	/**
	 * One room's page, opened from its card on the Rooms page (Trevor, 2026-12-19, option B):
	 * the room's editor, the way back to Rooms on the byline (no Back button), and Duplicate
	 * and Delete on the title's row. Every change is kept on this device as it is made.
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
		void goto(resolve('/room-map/[id]', { id: copy.id }));
	}

	function remove() {
		if (!room) return;
		rooms.remove(room.id);
		void goto(resolve('/room-map'));
	}
</script>

<Page {title} wide fill full={!!room}>
	{#snippet subtitle()}
		<span class="crumbs"
			><a href={resolve('/room-map')} data-way-back>{t('room.rooms.title')}</a>
			<span aria-hidden="true">›</span>
			{title}</span
		>
	{/snippet}
	{#snippet actions()}
		<IconButton
			icon="copy"
			label={t('room.rooms.duplicate')}
			disabled={!room}
			onclick={duplicate}
		/>
		<DeleteButton
			label={t('room.rooms.delete')}
			disabled={!room}
			onclick={() => (deleting = true)}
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

<style>
	.crumbs a {
		color: inherit;
	}
</style>
