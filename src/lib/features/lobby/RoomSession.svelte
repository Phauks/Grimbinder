<script lang="ts">
	import type { Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ActionList from '#lib/ui/primitives/ActionList.svelte';
	import ActionRow from '#lib/ui/primitives/ActionRow.svelte';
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
		/** What is on in the room is a page of its own, so Session has the way back to the Room. */
		away?: boolean;
		/** What else whoever runs the room can do here, a list above the Room's. */
		children?: Snippet;
	}
	let { room, onVote, away = false, children }: Props = $props();
	let leaving = $state(false);

	async function leave() {
		const { code } = room;
		if (code) await leaveRoom(code);
		await goto(resolve('/'));
	}
</script>

{#if room.runs}{@render children?.()}{/if}
<ActionList title={t('room.lobby.title')}>
	{#if room.runs}
		{#if away}<ActionRow icon="room" label={t('room.session.back')} href={resolve('/room')} />{/if}
		{#if onVote}<ActionRow
				icon="vote"
				label={t('room.scriptVote.button')}
				disabled={room.place === 'person'}
				onclick={onVote}
			/>{/if}
		<CloseRoom text={t('room.lobby.closeText')} onClosed={noteRoomClosed} />
	{:else}
		<ActionRow
			icon="leave"
			label={t('room.lobby.leave')}
			disabled={!room.code}
			onclick={() => (leaving = true)}
		/>
	{/if}
</ActionList>

<ConfirmDialog
	bind:open={leaving}
	title={t('room.lobby.leaveTitle')}
	description={t('room.lobby.leaveText')}
	danger
	onConfirm={() => void leave()}
/>
