<script lang="ts">
	import { heldOf } from '#lib/core/sync/room-voice-moderation.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { callFaces, ownFace, type CallFace } from './call-faces.ts';
	import { facesOf } from './faces-of.ts';
	import CallFaceView from './CallFaceView.svelte';
	import OwnFace from './OwnFace.svelte';
	import CallRemovedState from './moderation/CallRemovedState.svelte';
	import ReportCameraButton from './moderation/ReportCameraButton.svelte';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * The Beside the board view (Trevor, 2026-12-17: "videos on the right side"): a column of
	 * faces beside the board, your own last with your microphone and camera on it, and a tap
	 * shows one big above them, with Back to small (on a phone, over the board: SpotlightFace). `column` where there is room, two across;
	 * `narrow` on a phone, one across, scrolling.
	 *
	 * Shown only while the room's call is on: the Storyteller starts and ends it with the Voice
	 * and video switch in More's Session (CallSwitch).
	 */
	interface Props {
		call: VoiceCall;
		layout: 'narrow' | 'column';
	}
	let { call, layout }: Props = $props();

	const faces = $derived(callFaces(facesOf(call), false));
	const own = $derived(ownFace(facesOf(call)));
	const spotlit = $derived(faces.find((face) => face.id === call.spotlit));
	const unavailable = $derived(call.status === 'unavailable' || call.status === 'failed');

	function nameOf(face: CallFace): string {
		return face.id === 'storyteller'
			? t('voice.call.storyteller')
			: face.name || t('voice.call.youAlone');
	}
	function marks(face: CallFace) {
		return heldOf(call.moderation, face.id);
	}
	function tap(face: CallFace): void {
		call.spotlight(call.spotlit === face.id ? undefined : face.id);
	}
</script>

<section class="call {layout}" aria-label={t('voice.call.title')} data-testid="call-panel">
	{#if call.on}
		{#if call.moderation.removed}
			<CallRemovedState {call} />
		{:else if unavailable}
			<NoneState as="div" text={call.problem} testid="call-problem" />
		{:else}
			{#if spotlit && layout === 'column'}
				<div class="spot" data-testid="call-spotlight">
					<div class="big">
						<CallFaceView
							face={spotlit}
							speaking={call.speaking.includes(spotlit.id)}
							{...marks(spotlit)}
						/>
					</div>
					<div class="spot-bar">
						<ReportCameraButton {call} member={spotlit.id} name={nameOf(spotlit)} />
						<Button onclick={() => call.spotlight(undefined)}>{t('voice.call.backToSmall')}</Button>
					</div>
				</div>
			{/if}
			<ul class="tiles">
				{#each faces as face (face.id)}
					<li data-spot={face.id === call.spotlit || undefined}>
						<button
							type="button"
							aria-pressed={face.id === call.spotlit}
							aria-label={face.id === call.spotlit
								? t('voice.call.spotlit', { name: nameOf(face) })
								: t('voice.call.spotlight', { name: nameOf(face) })}
							onclick={() => tap(face)}
						>
							<CallFaceView {face} speaking={call.speaking.includes(face.id)} {...marks(face)} />
						</button>
					</li>
				{/each}
				<li><OwnFace {call} face={own} /></li>
			</ul>
		{/if}
	{/if}
</section>

<style>
	.call {
		display: grid;
		gap: var(--space-2);
		align-content: start;
		min-inline-size: 0;
	}
	.tiles {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-1);
	}
	.column .tiles {
		grid-template-columns: repeat(2, 1fr);
	}
	.narrow .tiles {
		grid-template-columns: 1fr;
	}
	li {
		aspect-ratio: 4 / 3;
	}
	li {
		position: relative;
		min-inline-size: 0;
		border-radius: var(--radius-md);
	}
	li[data-spot] {
		outline: calc(0.15 * var(--u)) solid var(--accent);
		outline-offset: calc(-0.15 * var(--u));
	}
	li > button {
		all: unset;
		display: block;
		inline-size: 100%;
		block-size: 100%;
		min-block-size: var(--tap-target);
		cursor: pointer;
		border-radius: var(--radius-md);
	}
	li > button:focus-visible {
		box-shadow: var(--focus-glow);
	}
	.spot {
		display: grid;
		gap: var(--space-1);
	}
	.big {
		aspect-ratio: 4 / 3;
	}
	.spot-bar {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-2);
	}
</style>
