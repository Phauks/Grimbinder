<script lang="ts">
	import { marksOf } from '#lib/core/sync/room-voice-moderation.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { dragReorder } from '#lib/ui/drag-reorder.ts';
	import { arrangeFaces, callFaces, ownFace, type CallFace } from './call-faces.ts';
	import { facesOf } from './faces-of.ts';
	import CallFaceView from './CallFaceView.svelte';
	import OwnFace from './OwnFace.svelte';
	import CallRemovedState from './moderation/CallRemovedState.svelte';
	import ReportCameraButton from './moderation/ReportCameraButton.svelte';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * The Beside the board view (Trevor, 2026-12-17: "videos on the right side"): a column of
	 * faces beside the board, your own last, and a tap
	 * shows one big above them, with Back to small (on a phone, over the board: SpotlightFace). `column` where there is room, two across;
	 * `narrow` on a phone, one across, scrolling.
	 *
	 * Shown only while the room's call is on: the Storyteller starts and ends it with the Voice
	 * and Video switches in the pane's Call view (CallSwitch).
	 */
	interface Props {
		call: VoiceCall;
		layout: 'narrow' | 'column';
	}
	let { call, layout }: Props = $props();

	const all = $derived(callFaces(facesOf(call), false));
	const faces = $derived(arrangeFaces(all, call.placed.pinned, call.placed.order, call.spotlit));
	// A tile scrolled out of the column gets no camera (Trevor, 2026-12-18: saving data).
	function watched(speaker: string) {
		return (node: HTMLElement) => {
			const observer = new IntersectionObserver(([entry]) =>
				call.unseen.seen(speaker, entry.isIntersecting)
			);
			observer.observe(node);
			return () => {
				observer.disconnect();
				call.unseen.seen(speaker, true);
			};
		};
	}
	const reorder = (id: string, onto: string) =>
		call.placed.arrange(
			id,
			onto,
			faces.map((face) => face.id)
		);
	const own = $derived(ownFace(facesOf(call)));
	const spotlit = $derived(all.find((face) => face.id === call.spotlit));
	const unavailable = $derived(call.status === 'unavailable' || call.status === 'failed');

	function nameOf(face: CallFace): string {
		return face.id === 'storyteller'
			? t('voice.call.storyteller')
			: face.name || t('voice.call.youAlone');
	}
	function marks(face: CallFace) {
		return marksOf(call.moderation, face.id);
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
			<NoneState as="div" text={call.problem ?? ''} testid="call-problem" />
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
					{@const pinned = call.placed.pinned.includes(face.id)}
					<li
						data-pinned={pinned || undefined}
						data-reorder-id={face.id}
						data-testid="call-tile"
						{@attach dragReorder({ id: face.id, onmove: reorder })}
						{@attach watched(face.id)}
					>
						<button
							type="button"
							class="enlarge"
							aria-label={t('voice.call.spotlight', { name: nameOf(face) })}
							onclick={() => tap(face)}
						>
							<CallFaceView {face} speaking={call.speaking.includes(face.id)} {...marks(face)} />
						</button>
						<span class="pin"
							><IconButton
								icon={pinned ? 'unpinFace' : 'pinFace'}
								label={t(pinned ? 'voice.call.unpin' : 'voice.call.pin', { name: nameOf(face) })}
								aria-pressed={pinned}
								data-testid="call-pin"
								onclick={() => call.placed.pin(face.id, !pinned)}
							/></span
						>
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
		position: relative;
		min-inline-size: 0;
		border-radius: var(--radius-md);
	}
	/* Each face's pin, in its top corner, clear of the name at its foot. */
	.pin {
		position: absolute;
		inset-inline-start: var(--space-1);
		inset-block-start: var(--space-1);
		z-index: var(--z-above);
	}
	/* Being dragged to another place (dragReorder): lifted above the others. */
	li:global([data-reordering]) {
		z-index: var(--z-above-2);
		scale: 1.05;
		box-shadow: var(--shadow);
		cursor: grabbing;
	}
	li > .enlarge {
		all: unset;
		display: block;
		inline-size: 100%;
		block-size: 100%;
		min-block-size: var(--tap-target);
		cursor: pointer;
		border-radius: var(--radius-md);
	}
	li > .enlarge:focus-visible {
		box-shadow: var(--focus-glow);
	}
	.spot {
		display: grid;
		gap: var(--space-1);
	}
	.spot-bar {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-2);
	}
</style>
