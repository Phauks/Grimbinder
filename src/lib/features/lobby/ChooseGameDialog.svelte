<script lang="ts">
	import { onDestroy } from 'svelte';
	import { shuffled } from '#lib/core/rules/night/info-token-characters.ts';
	import { clearNextGame } from '#lib/features/game/next-game.ts';
	import NewGame from '#lib/features/grimoire/NewGame.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import NewGameDialog from '#lib/features/modes/NewGameDialog.svelte';
	import RoomVoteSheet from '#lib/features/room/RoomVoteSheet.svelte';
	import { pickFromVote, type VotePick } from '#lib/features/room/vote-pick.ts';
	import type { RoomBefore } from './room-before.svelte.ts';
	import { roomSetup } from '#lib/features/room/room-setup.svelte.ts';

	/**
	 * New game over the Room (Trevor, 2026-12-22), so its people and their call stay while the
	 * game is chosen: New game's own content, and the room's vote on what to play. Online, the
	 * people in the room take the seats, in a random order when Random seats is on.
	 */
	interface Props {
		room: RoomBefore;
		open: boolean;
		/** The room's vote is open over it. */
		voting: boolean;
	}
	let { room, open = $bindable(), voting = $bindable() }: Props = $props();

	let newGame = $state<NewGame>();
	let asking = $state(false);
	let go: (() => void) | undefined;
	const devices = $derived(room.place !== 'person');

	/** The Storyteller has no seat; a game the app runs seats everyone. */
	function names(appRuns: boolean): string[] | undefined {
		if (room.place !== 'online') return undefined;
		const seated = room.people.filter((p) => appRuns || p.id !== room.storyteller);
		const inOrder = roomSetup.current.random ? shuffled(seated) : seated;
		return inOrder.map((p) => p.name);
	}
	function ready(runs: 'storyteller' | 'app', again: () => void): boolean {
		const named = room.people.some((p) => p.id === room.me);
		if (runs === 'app') {
			if (room.storyteller) room.stepDown();
			return true;
		}
		// With no room, or no name in it, there is nobody to say it of.
		if (!devices || !named || room.storyteller) return true;
		go = again;
		asking = true;
		return false;
	}
	function become() {
		room.become();
		waiting = true;
	}
	/** The room has still to say this device's person is the Storyteller; then the game starts. */
	let waiting = $state(false);
	$effect(() => {
		if (!waiting || !room.storyteller) return;
		waiting = false;
		go?.();
		go = undefined;
	});

	function play(pick: VotePick) {
		if (open && newGame) newGame.applyVote(pick);
		else {
			pickFromVote(pick);
			open = true;
		}
	}
	onDestroy(clearNextGame);
</script>

<NewGameDialog bind:open title={t('room.lobby.choose')}>
	{#if open}<NewGame
			bind:this={newGame}
			onRoomVote={() => (voting = true)}
			gathered={{ names, devices, ready, people: devices ? room.people.length : 0 }}
		/>{/if}
</NewGameDialog>
<RoomVoteSheet bind:open={voting} onPlay={play} />
<ConfirmDialog
	bind:open={asking}
	title={t('room.lobby.becomeTitle')}
	description={t('room.lobby.becomeText')}
	onConfirm={become}
/>
