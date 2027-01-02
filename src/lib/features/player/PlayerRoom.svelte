<script lang="ts">
	import { useSharedWords } from '#lib/features/reference/game-words.svelte.ts';
	import JoinPanel from '#lib/features/room/JoinPanel.svelte';
	import { joinRoom } from '#lib/features/room/join-room.ts';
	import { lastRoom } from '#lib/features/room/room-memory.svelte.ts';
	import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';

	/**
	 * The live room on /play (plan J12, Trevor 2026-10-23: no Room tab): Join game's code form
	 * until the phone is in a room, then one "You" row over the tabs. The room's link and join
	 * code are the page's own Share, as on the board's Script (plan J20).
	 */
	interface Props {
		/**
		 * The room a join link named; null for Join game's code form; left out, the room this
		 * phone last joined, shown only while the phone is in it.
		 */
		initialCode?: string | null;
		/** A typed code was entered; without it the panel switches rooms in place. */
		onCode?: (code: string) => void;
		/** Told whether a room vote is open: its ballot is then the page (Trevor, 2026-10-26). */
		onVoting?: (voting: boolean) => void;
		/** The room this phone is in now, for the settings cog (plan E2); undefined when none. */
		onRoom?: (room: string | undefined) => void;
		/** Told whether this phone has a seat to pick (JoinPanel). */
		onSeatToPick?: (unseated: boolean) => void;
		/** What the status box's Select seat does (JoinPanel). */
		selectSeat?: () => void;
	}

	let { initialCode, onCode, onVoting, onRoom, onSeatToPick, selectSeat }: Props = $props();
	// Any game may be the one joined, until its own screen says which.
	useSharedWords();
	// svelte-ignore state_referenced_locally
	let code = $state(initialCode === undefined ? lastRoom() : (initialCode ?? undefined));
	const enter = (next: string) => (onCode ? onCode(next) : (code = next));
</script>

<!-- Loaded once Join game shows it: a device already in a room never does. -->
{#snippet beside()}{#await import('#lib/features/room/GamesToResume.svelte') then { default: GamesToResume }}<GamesToResume
			onOpen={enter}
		/>{/await}{/snippet}
{#key code}
	<JoinPanel
		{code}
		onCode={enter}
		{beside}
		entry={initialCode !== undefined}
		joining={joinRoom}
		{onVoting}
		{onSeatToPick}
		{selectSeat}
		onJoined={(joined) =>
			onRoom?.(joined ? (normaliseRoomCode(code ?? '') ?? undefined) : undefined)}
	/>
{/key}
