<script lang="ts">
	import { callFaces, ownFace, YOU } from '../call-faces.ts';
	import { callWaiting } from '../call-state.ts';
	import CallControls from '../CallControls.svelte';
	import CallFaceView from '../CallFaceView.svelte';
	import { facesOf } from '../faces-of.ts';
	import { showGameCall, type GameCall } from '../game-call.svelte.ts';
	import { callFloat } from './call-float.svelte.ts';

	/**
	 * What the small call window shows (Trevor, 2026-12-24, picked "A: Whoever is talking"): that
	 * one face, your own in its corner, and your microphone and camera. Alone in the call, yours
	 * is the big one.
	 */
	interface Props {
		held: GameCall;
	}
	let { held }: Props = $props();
	// Once: the window is drawn again for each screen's call (call-float.svelte.ts).
	// svelte-ignore state_referenced_locally
	showGameCall(held);

	const call = $derived(held.call);
	const own = $derived(call && ownFace(facesOf(call)));
	const talker = $derived(
		call && callFaces(facesOf(call), false).find(({ id }) => id === callFloat.showing)
	);
	const big = $derived(talker ?? own);
	const waiting = $derived(call && callWaiting(call));
</script>

{#if call && own && big}
	<main data-testid="call-float">
		<div class="stage">
			<!-- Each person's own element, so the last one's picture never flashes as the next's. -->
			{#key big.id}
				<CallFaceView
					fill
					face={big}
					speaking={call.speaking.includes(big.id)}
					waiting={talker ? undefined : waiting}
				/>
			{/key}
			{#if talker}
				<div class="own">
					<CallFaceView fill face={own} speaking={call.speaking.includes(YOU)} {waiting} />
				</div>
			{/if}
		</div>
		<div class="controls"><CallControls {call} /></div>
	</main>
{/if}

<style>
	main {
		position: fixed;
		inset: 0;
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		background: var(--surface);
		color: var(--on-surface);
		font-size: 1.1rem;
	}
	.stage {
		position: relative;
		min-block-size: 0;
		isolation: isolate;
	}
	.own {
		position: absolute;
		inset-inline-end: var(--space-2);
		inset-block-end: var(--space-2);
		z-index: var(--z-above-2);
		inline-size: 28%;
		aspect-ratio: 4 / 3;
		border-radius: var(--radius-md);
		box-shadow: 0 0 0 calc(0.125 * var(--u)) var(--surface);
	}
	.controls {
		display: flex;
		justify-content: center;
		padding: var(--space-2);
	}
</style>
