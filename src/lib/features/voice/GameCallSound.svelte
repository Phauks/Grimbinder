<script lang="ts">
	import TalkAskCard from './talks/TalkAskCard.svelte';
	import CallAudio from './CallAudio.svelte';
	import CallSetup from './CallSetup.svelte';
	import LiveMark from './LiveMark.svelte';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import HostWaitingRoom from '#lib/features/waiting-room/HostWaitingRoom.svelte';
	import RecordYou from './recording/RecordYou.svelte';
	import StreamedYou from './streaming/StreamedYou.svelte';
	import { gameCallOf } from './game-call.svelte.ts';

	/**
	 * The voices of the room's call for a party game's page, what waits for an answer about a
	 * private talk, and the call's set-up: mounted once beside its lobby and its play, so nobody
	 * drops out as one gives way to the other. Nothing with no call. The waiting room covers the page
	 * here while the Storyteller is in it.
	 */
	interface Props {
		/** That the game is recorded or streamed, over the top; not where a bar says so (RoomBar). */
		mark?: boolean;
	}
	let { mark = true }: Props = $props();
	const gameCall = gameCallOf();
</script>

{#if gameCall?.call}<CallAudio call={gameCall.call} /><RecordYou call={gameCall.call} /><StreamedYou
		call={gameCall.call}
	/>{#if mark}<LiveMark floating />{/if}{/if}
{#if gameCall}<CallSetup {gameCall} />{/if}
{#if gameCall?.holdsSwitches && roomHost().waiting.inside}<HostWaitingRoom />{/if}
{#if gameCall?.call}<TalkAskCard call={gameCall.call} />{/if}
