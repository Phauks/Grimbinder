<script lang="ts">
	import { heldOf } from '#lib/core/sync/room-voice-moderation.ts';
	import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { callFaces } from './call-faces.ts';
	import { facesOf } from './faces-of.ts';
	import CallFaceView from './CallFaceView.svelte';
	import ReportCameraButton from './moderation/ReportCameraButton.svelte';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * On a phone, the face this phone spotlights sits in the middle of the board, over the
	 * script's logo, with Back to small under it (Trevor, 2026-12-17: spotlight mockup, built as
	 * mocked). It covers no seat and moves nothing: the board stays as it is beneath. Its parent
	 * is the board's own box, positioned.
	 */
	interface Props {
		call: VoiceCall;
	}
	let { call }: Props = $props();
	const face = $derived(
		call.spotlit ? callFaces(facesOf(call), false).find((f) => f.id === call.spotlit) : undefined
	);
	const name = $derived(
		face ? (face.id === STORYTELLER ? t('voice.call.storyteller') : face.name) : ''
	);
</script>

{#if face}
	<div class="centre" data-testid="call-spotlight">
		<div class="big">
			<CallFaceView
				{face}
				speaking={call.speaking.includes(face.id)}
				{...heldOf(call.moderation, face.id)}
			/>
		</div>
		<div class="bar">
			<ReportCameraButton {call} member={face.id} {name} />
			<Button onclick={() => call.spotlight(undefined)}>{t('voice.call.backToSmall')}</Button>
		</div>
	</div>
{/if}

<style>
	.centre {
		position: absolute;
		inset-inline: 0;
		inset-block-start: 50%;
		translate: 0 -50%;
		margin-inline: auto;
		inline-size: 50%;
		display: grid;
		justify-items: center;
		gap: var(--space-1);
		z-index: var(--z-above);
	}
	.big {
		inline-size: 100%;
		aspect-ratio: 4 / 3;
		border-radius: var(--radius-md);
		outline: calc(0.15 * var(--u)) solid var(--accent);
		outline-offset: calc(-0.15 * var(--u));
	}
	.bar {
		display: flex;
		gap: var(--space-1);
	}
</style>
