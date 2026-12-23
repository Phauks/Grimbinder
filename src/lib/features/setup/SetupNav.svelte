<script lang="ts">
	import type { Snippet } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import type { ResolvedPathname } from '$app/types';
	import { isGuarded } from '#lib/features/shell/shell.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';

	import CallControls from '#lib/features/voice/CallControls.svelte';
	import CaptionsStrip from '#lib/features/voice/CaptionsStrip.svelte';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';

	interface Props {
		/** Where Back goes, and its label; `onBack` instead where Back does more than open a page. */
		backHref?: ResolvedPathname;
		onBack?: () => void;
		/** Back shown but off (a step that can no longer go back without losing what was done). */
		backDisabled?: boolean;
		backLabel: string;
		/** The page has the call's microphone and camera on it already (a party game's lobby). */
		callOnPage?: boolean;
		/** The step's main action, on the right. */
		next: Snippet;
	}

	let {
		backHref,
		onBack,
		backDisabled = false,
		backLabel,
		callOnPage = false,
		next
	}: Props = $props();

	/** The room's call, still on from the Room while its Storyteller sets the game up. */
	const gameCall = gameCallOf();
	const call = $derived(!callOnPage && gameCall?.call?.reachable ? gameCall.call : undefined);
	/** Captions stay readable through the set-up, for a Storyteller who reads them. */
	const captioned = $derived(!!call && !!gameCall?.captioned);

	/**
	 * The phone's or browser's own Back does what the bar's does (Trevor, 2026-12-23). A screen
	 * that asks before it is left keeps its question (shell.ts), and one whose Back is off keeps
	 * the browser's.
	 */
	beforeNavigate((navigation) => {
		if (navigation.type !== 'popstate' || navigation.delta !== -1) return;
		if (backDisabled || isGuarded()) return;
		// Already on its way there.
		if (!onBack && navigation.to?.url.pathname === backHref) return;
		navigation.cancel();
		// Cancelling puts this screen's history entry back, which is done at the next popstate.
		addEventListener('popstate', back, { once: true });
	});
	function back() {
		if (onBack) onBack();
		else if (backHref) void goto(backHref, { replaceState: true });
	}
</script>

<!--
	The same bar at the bottom of every setup step (Trevor, 2026-10-16): Back on the left,
	the step's main action on the right.
-->
<nav
	class="setup-nav pinned-bottom"
	aria-label={t('setup.nav')}
	data-call={call && ''}
	data-captions={captioned ? '' : undefined}
>
	{#if call && captioned}<CaptionsStrip {call} />{/if}
	{#if call}<div class="call"><CallControls {call} /></div>{/if}
	<div class="bar">
		{#if onBack}<Button
				variant="quiet"
				icon="back"
				disabled={backDisabled}
				onclick={onBack}
				data-way-back>{backLabel}</Button
			>
		{:else}<Button
				variant="quiet"
				icon="back"
				href={backHref}
				data-sveltekit-replacestate
				data-way-back>{backLabel}</Button
			>{/if}
		{@render next()}
	</div>
</nav>

<style>
	/* Pinned to the screen's bottom edge, so it sits in the same place on every step. Its room
	   is kept below the whole page (`.pinned-bottom` in base.css). */
	.setup-nav {
		position: fixed;
		right: 0;
		bottom: 0;
		left: 0;
		z-index: var(--z-raised);
		border-top: 1px solid var(--border);
		background: var(--page-background, var(--surface));
	}
	/* Your microphone and camera, on a row of their own: the bar has no room beside its buttons. */
	.call {
		display: flex;
		justify-content: center;
		padding-top: var(--space-2);
	}
	.bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		max-width: var(--page-max);
		margin: 0 auto;
		padding: var(--space-2) var(--page-gutter) calc(var(--space-2) + env(safe-area-inset-bottom));
	}
</style>
