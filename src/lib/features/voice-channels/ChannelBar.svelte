<script lang="ts">
	import { resolve } from '$app/paths';
	import { chatPath } from '#lib/core/sync/message-push.ts';
	import { YOU } from '#lib/features/voice/call-faces.ts';
	import CallControls from '#lib/features/voice/CallControls.svelte';
	import { screensHere } from '#lib/features/voice/call-screen.svelte.ts';
	import { showGameCall, type GameCall } from '#lib/features/voice/game-call.svelte.ts';
	import type { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { channelCall, type ChannelPlace } from './channel-call.svelte.ts';
	import ChannelFaces from './ChannelFaces.svelte';
	import ShareScreen from './ShareScreen.svelte';

	/**
	 * The voice channel this device is in, on every page: which one, who is there, and its
	 * microphone, camera and way out (Trevor picked it as mocked, 2026-12-27). At the foot of the
	 * menu on a wide screen, and of the page elsewhere (`foot`).
	 */
	interface Props {
		held: GameCall;
		call: VoiceCall;
		place: ChannelPlace;
		foot?: boolean;
	}
	let { held, call, place, foot = false }: Props = $props();
	// The frame draws a new bar for another call.
	// svelte-ignore state_referenced_locally
	showGameCall(held);

	const speaking = $derived(
		call.speaking.map((id) => channelCall.people[id === YOU ? (call.you ?? '') : id]?.username)
	);
</script>

<!-- `data-holds-update`: a new version of the app waits, as loading it would end the call. -->
<section
	class:foot
	class:pinned-bottom={foot}
	aria-label={t('voice-channels.yours')}
	data-holds-update
	data-testid="channel-bar"
>
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved, then its hash -->
	<a href={resolve('/') + chatPath(place.channel).slice(1)}>
		<span class="mark" data-in={call.status === 'in' || undefined}><Icon name="sound" /></span>
		<span class="words">
			<span class="name">{place.name}</span>
			<span class="group">{call.problem ?? place.group}</span>
		</span>
		{#if !foot}<ChannelFaces people={Object.values(channelCall.people)} {speaking} most={2} />{/if}
	</a>
	<div class="buttons">
		<CallControls {call} react={false} />
		{#if !foot && screensHere()}<ShareScreen {call} />{/if}
		<IconButton
			outlined
			icon="callLeave"
			label={t('voice-channels.leave')}
			data-testid="channel-leave"
			onclick={() => channelCall.leave()}
		/>
	</div>
</section>

<style>
	section {
		flex: none;
		display: grid;
		gap: var(--space-2);
		margin-block-start: var(--space-2);
		margin-inline: calc(-1 * var(--menu-inset));
		padding: var(--space-2) calc(var(--menu-inset) + var(--space-1));
		border-block-start: 1px solid var(--border);
	}
	a {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-inline-size: 0;
		min-block-size: var(--tap-target);
		color: inherit;
		text-decoration: none;
	}
	a:focus-visible {
		box-shadow: var(--focus-glow);
	}
	.mark {
		display: grid;
		flex: none;
		color: var(--on-surface-muted);
		font-size: 1.3rem;
	}
	.mark[data-in] {
		color: var(--call-speaking);
	}
	.words {
		display: grid;
		flex: 1;
		min-inline-size: 0;
		line-height: calc(1.25 * var(--line-spacing));
	}
	.name,
	.group {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.name {
		font-weight: 600;
	}
	.group {
		color: var(--on-surface-muted);
		font-size: 0.8rem;
	}
	.buttons {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-1);
	}
	/* Every button apart from the next by as much, the two that come together too. */
	section:not(.foot) .buttons :global(.controls) {
		display: contents;
	}
	/* As tall as `.pinned-bottom` keeps room for (base.css). */
	.foot {
		position: fixed;
		inset: auto 0 0;
		z-index: var(--z-raised);
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		padding: var(--space-2) max(env(safe-area-inset-right), var(--space-3))
			calc(var(--space-2) + env(safe-area-inset-bottom))
			max(env(safe-area-inset-left), var(--space-3));
		background: var(--surface-raised);
	}
	.foot > a {
		flex: 1;
	}
</style>
