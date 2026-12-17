<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import { heldOf } from '#lib/core/sync/room-voice-moderation.ts';
	import type { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';
	import CallMarks from '#lib/features/voice/moderation/CallMarks.svelte';
	import CallModerationMenu from '#lib/features/voice/moderation/CallModerationMenu.svelte';
	import CallOutList from '#lib/features/voice/moderation/CallOutList.svelte';
	import CallRemovedState from '#lib/features/voice/moderation/CallRemovedState.svelte';
	import CameraReports from '#lib/features/voice/moderation/CameraReports.svelte';
	import ReportCameraButton from '#lib/features/voice/moderation/ReportCameraButton.svelte';
	import { watchModeration } from '#lib/features/voice/moderation/moderation-notices.svelte.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	// Spike test bench for the Storyteller's call moderation: the real controls
	// (features/voice/moderation/) on bare lists, until the Rooms pane and camera tiles are built
	// (mockups OK'd by Trevor 2026-12-17: /mnt/project-files/online-play/moderation-mockups/).
	interface Props {
		call: VoiceCall;
		isStoryteller: boolean;
		people: string[];
		nameOf: (id: string) => string;
	}
	let { call, isStoryteller, people, nameOf }: Props = $props();
	watchModeration(() => call);

	/** What the Storyteller did to this device, in words. */
	const mine = $derived(
		[
			call.moderation.muted && 'muted',
			call.moderation.cameraOff && 'camera off',
			call.moderation.removed && 'out of the call'
		].filter(Boolean)
	);
</script>

<section data-testid="voice-moderation">
	<h2>Moderation</h2>
	{#if isStoryteller}
		<ul data-testid="call-people">
			{#each people.filter((id) => !heldOf(call.moderation, id).removed) as id (id)}
				{@const held = heldOf(call.moderation, id)}
				<li data-member={id}>
					<PlayerBadge name={nameOf(id) as PlayerName} />
					<CallMarks muted={held.muted} cameraOff={held.cameraOff} />
					<CallModerationMenu {call} member={id} name={nameOf(id)} />
				</li>
			{/each}
		</ul>
		<h3>Out of the call</h3>
		<CallOutList {call} {nameOf} />
		<h3>Reported cameras</h3>
		<CameraReports {call} {nameOf} />
	{:else}
		<p data-testid="voice-moderated">{mine.length ? mine.join(', ') : 'None'}</p>
		<CallRemovedState {call} />
		<ul>
			{#each people as id (id)}
				<li data-member={id}>
					<PlayerBadge name={nameOf(id) as PlayerName} />
					<ReportCameraButton {call} member={id} name={nameOf(id)} />
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-1);
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-1);
	}
</style>
