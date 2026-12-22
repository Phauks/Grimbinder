<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { AvatarId } from '#lib/core/avatars/index.ts';
	import { FACE_RADIUS, seatFrame, type FrameId } from '#lib/core/frames/index.ts';
	import AvatarFace from './AvatarFace.svelte';
	import FrameDrawing from './FrameDrawing.svelte';

	/**
	 * Someone's avatar in their laurel, filling the box its parent gives it: their picture or
	 * initials, or `face` in their place. A seat draws its own (SeatDisc); this is for the places
	 * a person shows outside a game.
	 */
	interface Props {
		name: string;
		avatar?: AvatarId;
		picture?: string;
		frame?: FrameId;
		face?: Snippet;
		testid?: string;
	}

	let { name, avatar = 'initials', picture, frame, face, testid = 'avatar' }: Props = $props();
	const laurel = $derived(seatFrame(frame));
</script>

<span class="avatar" data-testid={testid}
	><span class="face" style:inset="{50 - (laurel.faceRadius ?? FACE_RADIUS)}%"
		>{#if face}{@render face()}{:else}<AvatarFace {avatar} {name} {picture} />{/if}</span
	>
	{#if laurel.drawing.length}<span class="drawn"><FrameDrawing frame={laurel} /></span>{/if}</span
>

<style>
	.avatar {
		position: relative;
		display: block;
		width: 100%;
		height: 100%;
		border-radius: 50%;
	}
	.face {
		position: absolute;
		overflow: hidden;
		border-radius: 50%;
		background: var(--token-face);
	}
	.drawn {
		position: absolute;
		inset: 0;
	}
</style>
