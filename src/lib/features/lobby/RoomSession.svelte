<script lang="ts">
	import type { Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import CloseRoom from '#lib/features/room/CloseRoom.svelte';
	import { noteRoomClosed } from '#lib/features/surveys/moments.ts';
	import { leaveRoom } from '#lib/features/room/room-connection.ts';
	import type { RoomBefore } from './room-before.svelte.ts';

	/**
	 * More's Session in the Room: the room's vote on the device that runs it, and the way out
	 * for everyone. The device that runs the room closes it, as nobody else could start a game
	 * there; making someone else the Storyteller first keeps it open.
	 */
	interface Props {
		room: RoomBefore;
		/** Opens the room's vote; none at the open table, where nobody is choosing a game. */
		onVote?: () => void;
		/** What else whoever runs the room can do here. */
		children?: Snippet;
	}
	let { room, onVote, children }: Props = $props();
	let leaving = $state(false);

	async function leave() {
		const { code } = room;
		if (code) await leaveRoom(code);
		await goto(resolve('/'));
	}
</script>

{#if room.runs}
	{@render children?.()}
	{#if onVote}<Button
			variant="quiet"
			icon="vote"
			disabled={room.place === 'person'}
			onclick={onVote}>{t('room.scriptVote.button')}</Button
		>{/if}
	<CloseRoom text={t('room.lobby.closeText')} onClosed={noteRoomClosed} />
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
