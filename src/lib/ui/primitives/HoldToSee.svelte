<script lang="ts">
	import type { Snippet } from 'svelte';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { holding, tapping } from './holding.ts';

	/**
	 * Something secret shown only while a finger, mouse button or Space is held on it, so a
	 * neighbour can't glance at it (Trevor, 2026-10-19: the locked draw; 2026-10-26: a player's
	 * character on their own phone). Letting go, losing the pointer or the page going hidden
	 * hides it again. Pointer Events, touch first. With Press instead of hold on (Settings > Text),
	 * a tap shows it and another hides it, for someone who can't keep a finger down.
	 */
	interface Props {
		/** Held now. */
		held?: boolean;
		/** The button's name, and the face shown while it is not held. */
		label: string;
		/** The same while Press instead of hold is on: "Press to see ...". */
		tapLabel: string;
		/** What shows while held. */
		children: Snippet;
		/**
		 * What is there while it isn't, in place of the round token with its name on it: a card's
		 * back. It is as wide as its box then, and takes its shape from the two.
		 */
		face?: Snippet;
		/** Told on every press and release. */
		onhold?: (on: boolean) => void;
		testid?: string;
		/**
		 * Images the held content shows (a character's icon), fetched and decoded while it is
		 * still hidden. The content is only created on the first hold, and its lazy image would
		 * otherwise leave the token blank for a moment (Trevor, 2026-11-01); an image already in
		 * the browser's memory cache shows at once, as on every later hold.
		 */
		preload?: readonly (string | undefined)[];
	}

	let {
		held = $bindable(false),
		label,
		tapLabel,
		children,
		face,
		onhold,
		testid,
		preload = []
	}: Props = $props();

	const tap = $derived(preferences.current.tapToSee);
	const name = $derived(tap ? tapLabel : label);

	/** Every preload image is decoded (or failed); marked on the button for tests. */
	let preloaded = $state(false);
	// Kept referenced until the content goes, so the browser keeps the decoded images in memory.
	$effect(() => {
		let live = true;
		preloaded = false;
		const warmed = preload
			.filter((src): src is string => !!src)
			.map((src) => {
				const img = new Image();
				// As the token's own <img>, so homebrew hosts that block hotlinking still answer.
				img.referrerPolicy = 'no-referrer';
				img.src = src;
				return img;
			});
		void Promise.all(warmed.map((img) => img.decode().catch(() => undefined))).then(() => {
			if (live && warmed.length > 0) preloaded = true;
		});
		return () => {
			live = false;
			warmed.splice(0);
		};
	});

	function hold(on: boolean) {
		if (held === on) return;
		held = on;
		onhold?.(on);
	}
	const press = $derived(tap ? tapping(() => held, hold) : holding(hold));
</script>

<!-- Held down to show; let go (or lose the pointer) to hide again. Its name is the face's words
     until it shows, then what it shows, so a screen reader can read the secret too. -->
<button
	type="button"
	class="hold"
	class:shaped={face}
	data-testid={testid}
	aria-pressed={held}
	aria-label={held ? undefined : name}
	data-preloaded={preloaded ? '' : undefined}
	{@attach press}
>
	<!-- With images to show, the secret stays mounted under the face, unseen and out of the
	     accessibility tree, so they are already loaded and drawn the moment it is held (a newly
	     made image could be fetched again and show a frame late). Text alone mounts only when
	     held. -->
	{#if held || preload.some(Boolean)}<span
			class="secret"
			data-held={held ? '' : undefined}
			aria-hidden={!held}>{@render children()}</span
		>{/if}{#if !held}{#if face}<span class="own-face">{@render face()}</span>{:else}<span
				class="hidden-face">{name}</span
			>{/if}{/if}
</button>

<style>
	/* The face's own box: no button look, no text selection or callout. */
	.hold {
		display: grid;
		place-items: center;
		min-width: var(--hold-size, calc(10 * var(--u)));
		min-height: var(--hold-size, calc(10 * var(--u)));
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: none;
		color: inherit;
		user-select: none;
		-webkit-touch-callout: none;
		-webkit-user-select: none;
	}
	/* The secret and the face share one cell, so seeing it moves nothing. */
	.secret,
	.own-face,
	.hidden-face {
		grid-area: 1 / 1;
	}
	.shaped {
		width: 100%;
		min-width: 0;
		min-height: 0;
		border-radius: 8% / 5.7%;
	}
	.shaped > * {
		width: 100%;
	}
	.secret:not([data-held]) {
		visibility: hidden;
	}
	/* The same size as the token it hides, so seeing it moves nothing. */
	.hidden-face {
		display: grid;
		place-items: center;
		box-sizing: border-box;
		width: var(--hold-size, calc(10 * var(--u)));
		height: var(--hold-size, calc(10 * var(--u)));
		padding: var(--space-3);
		border-radius: 50%;
		background: var(--token-face);
		color: var(--on-token);
		box-shadow: inset 0 0 0 3px var(--token-rim); /* px-ok: token rim line, as RevealDialog */
		font-size: 0.9rem;
	}
</style>
