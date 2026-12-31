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
		/**
		 * At the foot of a table's own setup (PartyTable), not along the screen's: the table has the
		 * call's microphone and camera already.
		 */
		beside?: boolean;
		/** The step's main action, on the right. */
		next: Snippet;
	}

	let { backHref, onBack, backDisabled = false, backLabel, beside = false, next }: Props = $props();

	/** The room's call, still on from the Room while its Storyteller sets the game up. */
	const gameCall = gameCallOf();
	const call = $derived(!beside && gameCall?.call?.reachable ? gameCall.call : undefined);
	/** Captions stay readable through the set-up, for a Storyteller who reads them. */
	const captioned = $derived(!!call && !!gameCall?.captioned);

	/**
	 * The microphone and camera sit between Back and the step's action (Trevor, 2026-12-23:
	 * "things were in different lines and lost space"), and take a row above them only where the
	 * bar is too narrow for all three, as on a phone. On one line each part
	 * is as wide as what it holds; on two, Back and the action give way (a label wraps) only
	 * once they fill the bar themselves, so the choice never flips back and forth.
	 */
	let bar = $state<DOMRectReadOnly>();
	let backW = $state(0);
	let callW = $state(0);
	let nextW = $state(0);
	const callRow = $derived(!!call && !!bar && backW + callW + nextW > bar.width);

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
	the step's main action on the right. In a call, your microphone and camera are between them.
-->
<nav
	class={['setup-nav', beside ? 'beside' : 'pinned-bottom']}
	aria-label={t('setup.nav')}
	data-call={call ? (callRow ? 'row' : 'line') : undefined}
	data-captions={captioned ? '' : undefined}
>
	{#if call && captioned}<CaptionsStrip {call} />{/if}
	<div class="bar" bind:contentRect={bar}>
		<span class="back" bind:offsetWidth={backW}
			>{#if onBack}<Button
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
				>{/if}</span
		>
		{#if call}<span class="call" bind:offsetWidth={callW}><CallControls {call} /></span>{/if}
		<span class="next" bind:offsetWidth={nextW}>{@render next()}</span>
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
		/* The same ground as the bar at the page's top (PageBar). */
		background: var(--dialog-background, var(--surface));
	}
	.bar {
		display: grid;
		grid-template-columns: auto auto;
		justify-content: space-between;
		align-items: center;
		gap: var(--space-2);
		max-width: var(--page-max);
		margin: 0 auto;
		padding: var(--space-2) var(--page-gutter) calc(var(--space-2) + env(safe-area-inset-bottom));
	}
	.setup-nav.beside {
		position: static;
		border: 0;
		background: none;
	}
	.beside .bar {
		padding: 0;
	}
	.back,
	.call,
	.next {
		display: flex;
	}
	.call {
		padding-inline: var(--space-2);
	}
	[data-call='line'] .bar {
		grid-template-columns: 1fr auto 1fr;
		column-gap: 0;
	}
	[data-call='line'] :is(.back, .next) {
		inline-size: max-content;
	}
	[data-call='line'] .next {
		justify-self: end;
	}
	/* The microphone and camera above, the other two under them (base.css keeps the row's room). */
	[data-call='row'] .call {
		grid-row: 1;
		grid-column: 1 / -1;
		justify-self: center;
	}
</style>
