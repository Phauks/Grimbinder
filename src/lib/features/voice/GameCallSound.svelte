<script lang="ts">
	import CallAudio from './CallAudio.svelte';
	import CallSetup from './CallSetup.svelte';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import HostWaitingRoom from '#lib/features/waiting-room/HostWaitingRoom.svelte';
	import RecordYou from './recording/RecordYou.svelte';
	import { gameCallOf } from './game-call.svelte.ts';

	/**
	 * The voices of the room's call for a party game's page, and its set-up: mounted once beside
	 * its lobby and its play, so nobody drops out as one gives way to the other. Nothing with no call. The waiting room
	 * covers the page here while the Storyteller is in it.
	 */
	const gameCall = gameCallOf();
</script>

{#if gameCall?.call}<CallAudio call={gameCall.call} /><RecordYou call={gameCall.call} />{/if}
{#if gameCall}<CallSetup {gameCall} />{/if}
{#if gameCall?.holdsSwitches && roomHost().waiting.inside}<HostWaitingRoom />{/if}
