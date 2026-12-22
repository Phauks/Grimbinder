<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import CallSwitch from '#lib/features/voice/CallSwitch.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { leaveRoom } from '#lib/features/room/room-connection.ts';
	import type { RoomBefore } from './room-before.svelte.ts';

	/**
	 * More's Session in the Room: the call's Voice, Video and Chat and the room's vote on the
	 * device that runs it, and the way out for everyone. Leaving on the device that runs the
	 * room closes it, as nobody else could start a game there; making someone else the
	 * Storyteller first keeps it open.
	 */
	let { room, onVote }: { room: RoomBefore; onVote: () => void } = $props();
	let leaving = $state(false);
	const call = $derived(room.gameCall.call);

	async function leave() {
		const { code } = room;
		if (room.hosting) room.host.close();
		else if (code) await leaveRoom(code);
		await goto(resolve('/'));
	}
</script>

{#if room.hosting && call}<CallSwitch {call} />{/if}
{#if room.runs}
	<Button variant="quiet" icon="vote" disabled={room.place === 'person'} onclick={onVote}
		>{t('room.scriptVote.button')}</Button
	>
{/if}
<Button disabled={!room.code} onclick={() => (leaving = true)}
	>{room.runs ? t('room.lobby.close') : t('room.lobby.leave')}</Button
>

<ConfirmDialog
	bind:open={leaving}
	title={room.runs ? t('room.lobby.closeTitle') : t('room.lobby.leaveTitle')}
	description={room.runs ? t('room.lobby.closeText') : t('room.lobby.leaveText')}
	danger
	onConfirm={() => void leave()}
/>
