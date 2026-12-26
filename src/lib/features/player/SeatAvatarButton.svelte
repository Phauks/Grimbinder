<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { AvatarId } from '#lib/core/avatars/index.ts';
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { FrameId } from '#lib/core/frames/index.ts';
	import type { ShownFlags } from '#lib/core/profile/flags.ts';
	import type { PlanMark } from '#lib/core/profile/plan-mark.ts';
	import type { ProfileWords } from '#lib/core/profile/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import AvatarFace from '#lib/ui/seating/AvatarFace.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';

	/**
	 * A seat's avatar in its sheet's header (2026-10-27); a tap opens that player's profile
	 * (Trevor, 2026-10-28), over the sheet so nothing moves.
	 */
	interface Props {
		name: PlayerName;
		avatar: AvatarId;
		picture?: string;
		frame?: FrameId;
		flags?: ShownFlags;
		mark?: PlanMark;
		/** Their tag-line and details, as their phone shared them. */
		words?: ProfileWords;
		/** The live room and seat, for Add friend (plan F2). */
		friend?: { code: string; seatId: string };
		/** What its picture says besides: its tooltip, read out after its name. */
		state?: string;
		/** Its picture, in place of their avatar (the Players list's disc). */
		children?: Snippet;
	}

	let {
		name,
		avatar,
		picture,
		frame,
		flags,
		mark,
		words,
		friend,
		state: says,
		children
	}: Props = $props();
	let open = $state(false);
</script>

<button
	type="button"
	class="seat-avatar"
	data-testid="sheet-avatar"
	aria-label={t('player.seatProfile.open', { name })}
	title={says}
	onclick={() => (open = true)}
	>{#if children}{@render children()}{:else}<span class="face"
			><AvatarFace {avatar} {name} {picture} {flags} /></span
		>{/if}</button
>
<LazyDialog
	load={() => import('./PlayerProfileDialog.svelte')}
	bind:open
	{name}
	{avatar}
	{picture}
	{frame}
	{flags}
	{mark}
	{words}
	{friend}
/>

<style>
	.seat-avatar {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--tap-target);
		height: var(--tap-target);
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: none;
		color: inherit;
		cursor: zoom-in;
	}
	.face {
		display: block;
		width: calc(2.5 * var(--u));
		height: calc(2.5 * var(--u));
	}
</style>
