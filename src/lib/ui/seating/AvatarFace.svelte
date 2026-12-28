<script lang="ts">
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { initialsOf, type AvatarId } from '#lib/core/avatars/index.ts';
	import { ringFlag, type ShownFlags } from '#lib/core/profile/flags.ts';

	/**
	 * A player's avatar (plan R6) as a token face: their initials on the token's own colours
	 * (Trevor, 2026-10-23: "Initials for now"). Sized to the token, so it reads on a small
	 * corner mark and a full seat alike. `picture` (a link) is the player's own picture
	 * (Trevor, 2026-10-27), shown in place of the initials while it loads. A character the
	 * player picked stays in their Profile, never on a seat (Trevor, 2026-11-03). With no name
	 * and no picture yet, a figure, so it never reads as a blank token.
	 */
	interface Props {
		avatar: AvatarId;
		name: string;
		picture?: string;
		/** Their flags: one they show as a ring is drawn round the picture. */
		flags?: ShownFlags;
		/** The picture didn't load. */
		onfail?: () => void;
	}

	let { avatar, name, picture, flags, onfail }: Props = $props();
	let failed = $state<string>();
	const initials = $derived(initialsOf(name));
	const ring = $derived(ringFlag(flags));
</script>

<span
	class="avatar-face"
	data-avatar={avatar}
	data-picture={(picture && picture !== failed) || undefined}
	data-testid="avatar-face"
	>{#if picture && picture !== failed}<img
			src={picture}
			alt=""
			draggable="false"
			onerror={() => {
				failed = picture;
				onfail?.();
			}}
		/>{:else if !initials}<span class="nobody"><Icon name="account" /></span>{:else}<svg
			viewBox="0 0 100 100"
			aria-hidden="true"
			><text x="50" y="50" font-size="42" text-anchor="middle" dominant-baseline="central"
				>{initials}</text
			></svg
		>{/if}{#if ring}{#await import('#lib/ui/flags/FlagRing.svelte') then { default: FlagRing }}<FlagRing
				id={ring}
			/>{/await}{/if}</span
>

<style>
	.avatar-face {
		position: relative;
		display: block;
		width: 100%;
		height: 100%;
		border-radius: 50%;
		background: var(--token-face);
		color: var(--on-token);
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
		border-radius: 50%;
		object-fit: cover;
	}
	.nobody {
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
		opacity: 0.55;
		--icon-size: 62%;
	}
	.avatar-face > svg {
		display: block;
		width: 100%;
		height: 100%;
	}
	text {
		fill: currentColor;
		/* The same lettering as the player's name under the token. */
		font-family: var(--font-player);
		font-weight: var(--font-player-weight);
	}
</style>
