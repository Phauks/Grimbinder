<script lang="ts">
	import PersonAvatar from '#lib/features/friends/PersonAvatar.svelte';
	import NameText from '#lib/ui/primitives/NameText.svelte';
	import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import SignalBars from '#lib/ui/icons/SignalBars.svelte';
	import { isSlow } from './is-slow.ts';
	import { gameCallOf } from './game-call.svelte.ts';
	import ReactionMark from './ReactionMark.svelte';
	import CallMarks from './moderation/CallMarks.svelte';
	import RecordMark from './recording/RecordMark.svelte';
	import type { CallFace } from './call-faces.ts';
	import { callSettings } from './call-settings.svelte.ts';
	import { showPicture } from './show-picture.svelte.ts';

	/**
	 * One face in the call: their camera, or while it is off their own picture, or their initial
	 * when they have none (Trevor, 2026-12-17: "replace black screen with their profile
	 * picture"). Lit up while they talk ("you should see their video get highlighted"). Used for
	 * a tile and for the big spotlit face alike, so both look the same (Trevor, 2026-10-28).
	 */
	interface Props {
		face: CallFace;
		/** They are talking now. */
		speaking?: boolean;
		/** Marks the Storyteller set on them (moderation), shown in the corner. */
		muted?: boolean;
		cameraOff?: boolean;
		/** Your own face's name opens where it is changed (Trevor, 2026-12-17: "add a pencil"). */
		onRename?: () => void;
		/**
		 * What the face is waiting on, said on it while it waits (Trevor, 2026-12-18: "proper
		 * loading information"): joining the call, or joining again after it dropped.
		 */
		waiting?: string;
		/** The picture and a quick emoji alone in a circle, for a place that names it (a vote's clock). */
		bare?: boolean;
		/** It fills the box it is in, whatever frame this device picked (the small call window). */
		fill?: boolean;
	}
	let {
		face,
		speaking = false,
		muted = false,
		cameraOff = false,
		onRename,
		waiting,
		bare = false,
		fill = false
	}: Props = $props();

	// Their name in the room, yours too as the others see it (Trevor, 2026-12-17: "Instead of
	// You, show the profile name"); You only before the room has said it.
	const name = $derived(
		face.id === STORYTELLER
			? t('voice.call.storyteller')
			: face.name || (face.you ? t('voice.call.youAlone') : '')
	);

	const gameCall = gameCallOf();
	/** Their connection is slow (Trevor, 2026-12-24, picked "Small signal bars by the name"). */
	const slow = $derived(isSlow(gameCall?.call, face.id));

	// The frame this device picked (CallView): a circle or square, or the camera's own
	// rectangle, as its picture arrives (4:3, as cameras are asked for, until it does).
	const shape = $derived(bare ? 'circle' : fill ? 'fill' : callSettings.current.shape);
	let ratio = $state(4 / 3);
	function measure(event: Event) {
		const video = event.currentTarget as HTMLVideoElement;
		if (video.videoWidth && video.videoHeight) ratio = video.videoWidth / video.videoHeight;
	}
</script>

{#snippet bars()}{#if slow}<SignalBars slow label={t('common.slowConnection')} />{/if}{/snippet}

<span
	class="face"
	data-shape={shape}
	style:aspect-ratio={fill ? undefined : shape === 'video' ? ratio : 1}
	data-storyteller={face.id === STORYTELLER || undefined}
	data-speaking={speaking || undefined}
	data-waiting={waiting ? true : undefined}
	data-testid="call-face"
>
	{#if face.video}
		<!-- Never their sound: that plays once, from CallAudio, wherever the screen is. -->
		<video
			muted
			autoplay
			playsinline
			class:mirror={face.mirrored}
			onloadedmetadata={measure}
			onresize={measure}
			{@attach showPicture(face.video)}
		></video>
	{:else if face.picture}
		<img src={face.picture} alt="" data-testid="call-face-picture" />
	{:else if face.person}
		<span class="person"><PersonAvatar person={face.person} /></span>
	{:else}
		<span class="initial" aria-hidden="true">{name.slice(0, 1)}</span>
	{/if}
	{#if bare}<span class="visually-hidden">{name}</span>
	{:else if onRename}
		<button
			type="button"
			class="rename"
			aria-label={t('voice.call.rename', { name })}
			data-testid="call-rename"
			onclick={onRename}
			><span class="name">{@render bars()}{@render words()}<Icon name="edit" /></span></button
		>
	{:else}<span class="name">{@render bars()}{@render words()}</span>{/if}
	<span class="marks"
		>{#if !bare}<RecordMark who={face.id} />{/if}<ReactionMark
			who={face.id}
		/>{#if !bare && (muted || cameraOff)}<CallMarks {muted} {cameraOff} />{/if}</span
	>
	<span class="waiting" role="status" data-testid="call-waiting">{waiting ?? ''}</span>
</span>

{#snippet words()}<NameText {name} colour={face.colour} />{/snippet}

<style>
	.face {
		position: relative;
		display: grid;
		place-items: center;
		inline-size: 100%;
		overflow: hidden;
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		transition:
			box-shadow var(--duration-fast) var(--ease-out),
			scale var(--duration-fast) var(--ease-out);
	}
	/* Talking: a bright green frame, no glow, and a touch bigger, over its neighbours (Trevor,
	   2026-12-17: "the enlarge is fine, but we should do a bright single color"). */
	.face[data-speaking] {
		scale: 1.05;
		z-index: var(--z-above);
	}
	/* The frame is drawn over the picture: an inset shadow sat under a playing video, so a face
	   with its camera on showed no ring (Trevor, 2026-12-19). */
	.face[data-speaking]::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		box-shadow: inset 0 0 0 calc(0.25 * var(--u)) var(--call-speaking);
		pointer-events: none;
	}
	/* Waiting to join: the face dims under what it waits on, in its middle. */
	.face[data-waiting] > :is(video, img, .person, .initial) {
		opacity: 0.4;
	}
	.waiting {
		position: absolute;
		max-inline-size: 90%;
		text-align: center;
		color: var(--on-surface);
		font-size: 0.75rem;
	}
	.waiting:empty {
		display: none;
	}
	.face[data-shape='fill'] {
		block-size: 100%;
		min-block-size: 0;
		border-radius: inherit;
		scale: none;
	}
	.face[data-shape='circle'] {
		border-radius: 50%;
	}
	/* In a circle the corners are cut off: the name sits in the middle of the foot, the marks
	   in the middle of the top. */
	.face[data-shape='circle'] > :is(.name, .rename) {
		inset-inline-start: 50%;
		translate: -50% 0;
		max-inline-size: 70%;
	}
	.face[data-shape='circle'] > .marks {
		inset-inline-end: 50%;
		translate: 50% 0;
	}
	video,
	img {
		inline-size: 100%;
		block-size: 100%;
		object-fit: cover;
		display: block;
	}
	/* Your own camera as a mirror, as every video call shows it; the others' when they chose
	   Mirror my camera (Trevor, 2026-12-17: everyone sees it mirrored). */
	video.mirror {
		transform: scaleX(-1);
	}
	.person {
		block-size: 45%;
		aspect-ratio: 1;
	}
	.initial {
		font-family: var(--font-player);
		font-size: 1.6em;
		color: var(--on-surface-muted);
	}
	.name {
		position: absolute;
		inset-inline-start: var(--space-1);
		inset-block-end: var(--space-1);
		max-inline-size: calc(100% - 2 * var(--space-1));
		padding: 0 var(--space-1);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		border-radius: var(--radius-sm);
		background: var(--call-name-background);
		color: var(--on-surface);
		font-size: 0.75rem;
	}
	.face > .name > :global(svg) {
		margin-inline-end: 0.35em;
		vertical-align: -0.1em;
	}
	/* A tap target round a small label: the button's box is taller than the label it draws. */
	.rename {
		all: unset;
		box-sizing: border-box;
		position: absolute;
		inset-inline-start: var(--space-1);
		inset-block-end: var(--space-1);
		display: flex;
		align-items: flex-end;
		min-block-size: var(--tap-target);
		min-inline-size: var(--tap-target);
		max-inline-size: calc(100% - 2 * var(--space-1));
		cursor: pointer;
		z-index: var(--z-above);
	}
	.rename .name {
		position: static;
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		max-inline-size: 100%;
	}
	.rename:focus-visible {
		box-shadow: var(--focus-glow);
	}
	.marks {
		position: absolute;
		inset-inline-end: var(--space-1);
		inset-block-start: var(--space-1);
		display: flex;
		gap: var(--space-1);
	}
</style>
