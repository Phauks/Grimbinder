<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import CloseRoom from '#lib/features/room/CloseRoom.svelte';
	import { leaveRoom } from '#lib/features/room/room-connection.ts';
	import type { RoomBefore } from './room-before.svelte.ts';

	/**
	 * More's Session in the Room: the room's vote on the device that runs it, and the way out
	 * for everyone. The device that runs the room closes it, as nobody else could start a game
	 * there; making someone else the Storyteller first keeps it open.
	 */
	let { room, onVote }: { room: RoomBefore; onVote: () => void } = $props();
	let leaving = $state(false);

	async function leave() {
		const { code } = room;
		if (code) await leaveRoom(code);
		await goto(resolve('/'));
	}
</script>

{#if room.runs}
	<Button variant="quiet" icon="vote" disabled={room.place === 'person'} onclick={onVote}
		>{t('room.scriptVote.button')}</Button
	>
	<CloseRoom text={t('room.lobby.closeText')} />
{:else}
	<Button disabled={!room.code} onclick={() => (leaving = true)}>{t('room.lobby.leave')}</Button>
{/if}

<ConfirmDialog
	bind:open={leaving}
	title={t('room.lobby.leaveTitle')}
	description={t('room.lobby.leaveText')}
	danger
	onConfirm={() => void leave()}
/>
