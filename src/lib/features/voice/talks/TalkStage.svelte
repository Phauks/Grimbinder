<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { untrack } from 'svelte';
	import { facesFor, ownFace } from '../call-faces.ts';
	import { callSettings } from '../call-settings.svelte.ts';
	import CallFaceView from '../CallFaceView.svelte';
	import { facesOf } from '../faces-of.ts';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import TalkBar from './TalkBar.svelte';
	import TalkTitle from './TalkTitle.svelte';
	import type { TalkNow } from './talk-now.ts';

	/**
	 * A private talk as big faces over the grim (Trevor, 2026-12-22, on the look he picked:
	 * "Allow this to be customized as well"): the Call view's choice on this device. Its parent
	 * is the board's own box, which stays as it is underneath.
	 */
	interface Props {
		call: VoiceCall;
		talk: TalkNow;
	}
	let { call, talk }: Props = $props();
	const faces = $derived([
		...facesFor(facesOf(call), talk.others),
		...(talk.watches ? [] : [ownFace(facesOf(call))])
	]);

	/** How many faces side by side: in a tall box and in a wide one, so that they all fit. */
	const tall = $derived(faces.length > 2 ? 2 : 1);
	const wide = $derived(faces.length > 3 ? Math.ceil(faces.length / 2) : faces.length);

	// One camera at a time comes in its large picture, as for a face shown big (spotlight):
	// whoever last spoke here, so a talk of many costs little more than one of two.
	let first = $state<string>();
	$effect(() => {
		const speaking = call.speaking.find((id) => talk.others.includes(id));
		if (speaking) first = speaking;
	});
	const large = $derived(first && talk.others.includes(first) ? first : talk.others[0]);
	$effect(() => {
		if (large && untrack(() => call.spotlit) !== large) call.spotlight(large);
	});
	$effect(() => {
		const before = untrack(() => call.spotlit);
		return () => call.spotlight(before);
	});
</script>

<div class="stage" data-testid="talk-stage">
	<div><TalkTitle {call} {talk} /></div>
	<div
		class="faces"
		{@attach moreGlow}
		style:--tall-across={tall}
		style:--tall-rows={Math.ceil(faces.length / tall)}
		style:--wide-across={wide}
		style:--wide-rows={Math.ceil(faces.length / wide)}
		style:--fit={callSettings.current.shape === 'video' ? 0.75 : 1}
	>
		{#each faces as face (face.id)}<span class="big"
				><CallFaceView {face} speaking={call.speaking.includes(face.id)} /></span
			>{/each}
	</div>
	<TalkBar {call} {talk} />
</div>

<style>
	.stage {
		position: absolute;
		inset: 0;
		z-index: var(--z-raised);
		display: grid;
		grid-template-rows: auto minmax(0, 1fr) auto;
		gap: var(--space-3);
		padding: var(--space-3);
		background: var(--surface);
	}
	/* On a phone the title is under the board's corner buttons, which fill the row it is on. */
	@media (max-width: 40rem) {
		.stage {
			justify-items: center;
			padding-block-start: calc(var(--tap-target) + 2 * var(--space-2));
		}
		.faces {
			justify-self: stretch;
		}
	}
	.faces {
		container-type: size;
		display: flex;
		flex-wrap: wrap;
		place-content: safe center;
		gap: var(--space-2);
		overflow-y: auto;
	}
	/* As big as every row and column fits; `--fit` leaves room for a phone's tall picture. */
	.big {
		--across: var(--tall-across);
		--rows: var(--tall-rows);
		inline-size: min(
			(100cqw - (var(--across) - 1) * var(--space-2)) / var(--across),
			(100cqh - (var(--rows) - 1) * var(--space-2)) / var(--rows) * var(--fit)
		);
	}
	@container (min-aspect-ratio: 4 / 3) {
		.big {
			--across: var(--wide-across);
			--rows: var(--wide-rows);
		}
	}
	.big :global(.face) {
		border-radius: var(--radius-md);
	}
</style>
