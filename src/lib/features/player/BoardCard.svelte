<script lang="ts">
	import type { Snippet } from 'svelte';
	import { ringMiddle } from '#lib/features/nomination-vote/vote-clock.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import type { SeatPoint } from '#lib/ui/seating/seat-layout.ts';

	/**
	 * A card in the middle of this player's own board, inside the ring, with the board still in
	 * view round it (Trevor's pick, 2026-12-23, "A: Middle of the board"; "I don't want full
	 * screen"): what the Storyteller gives them at night (NightInfoCard) and their own character
	 * (CharacterCard).
	 */
	interface Props {
		label: string;
		testid: string;
		points: readonly SeatPoint[];
		board: { width: number; height: number };
		/** The corner's words, before the ✕. */
		head: Snippet;
		children: Snippet;
		/** Shows the ✕; none for a card that waits for an answer. */
		onClose?: () => void;
		/** Nearly the screen's width on a phone, for content that is read. */
		wide?: boolean;
		/** Where it is on the board, in px, for what keeps clear of it. */
		box?: { x: number; y: number; w: number; h: number };
	}

	let {
		label,
		testid,
		points,
		board,
		head,
		children,
		onClose,
		wide = false,
		// eslint-disable-next-line no-useless-assignment -- bindable: the grim's reminders keep clear of it
		box = $bindable()
	}: Props = $props();

	const centre = $derived(ringMiddle(points));
	let w = $state(0);
	let h = $state(0);
	$effect(() => {
		box = { x: (centre.x / 100) * board.width, y: (centre.y / 100) * board.height, w, h };
	});
	$effect(() => () => (box = undefined));
</script>

<section
	class="board-card"
	class:wide
	style:left="{centre.x}%"
	style:top="{centre.y}%"
	style:--board-card-room="{board.height * 0.92}px"
	aria-label={label}
	aria-live="polite"
	data-testid={testid}
	bind:offsetWidth={w}
	bind:offsetHeight={h}
>
	<header>
		{@render head()}
		{#if onClose}<IconButton icon="close" label={t('common.close')} onclick={onClose} />{/if}
	</header>
	<div class="content">{@render children()}</div>
</section>

<style>
	.board-card {
		position: absolute;
		z-index: var(--z-above-2);
		translate: -50% -50%;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		width: min(21rem, 52vw);
		max-height: var(--board-card-room, 80dvh);
		padding: 0 var(--space-2) var(--space-4) var(--space-4);
		border: 1px solid var(--heading);
		border-radius: var(--radius-lg);
		background: var(--surface-raised);
		box-shadow: var(--shadow);
		color: var(--on-surface);
	}
	header {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: space-between;
		min-height: var(--tap-target);
		color: var(--on-surface-muted);
		font-size: 0.95rem;
	}
	.content {
		min-height: 0;
		padding-inline-end: var(--space-2);
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	@media (max-width: 40rem) {
		.board-card {
			width: 11.5rem;
			padding: 0 var(--space-1) var(--space-3) var(--space-3);
		}
		.wide {
			width: calc(100vw - 2 * var(--space-4));
		}
	}
</style>
