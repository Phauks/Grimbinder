<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * The one row over a game's board, the Storyteller's and a player's alike (Trevor,
	 * 2026-12-17: "storyteller view seems much better, so we should look into consolidation"):
	 * ☰ and what sits beside it at the left (GameLead), the game's own buttons at the right. A
	 * fixed height, so what swaps in (Seating's tools, a player's status) never moves the board.
	 * Its buttons show icons on a phone and their words (`.tool-label`), each on one line, where
	 * there is room for them all: wider with your microphone and camera in the row.
	 */
	interface Props {
		/** What a screen reader calls the row. */
		label: string;
		/** Seating's own tools fill the row (BoardToolbar). */
		seating?: boolean;
		/** Stays at the top while a table taller than its room scrolls under it, out of sight. */
		held?: boolean;
		children: Snippet;
	}

	let { label, seating = false, held = false, children }: Props = $props();
</script>

<!-- Left out of the board's picture (screenshot.ts): it is the app's, not the game's. -->
<div
	class="toolbar game-toolbar"
	class:seating
	class:held
	role="toolbar"
	aria-label={label}
	data-screenshot="skip"
>
	{@render children()}
</div>

<style>
	.toolbar {
		/* A fixed height, so swapping in other controls never moves the board. */
		flex: none;
		box-sizing: border-box;
		height: var(--board-toolbar-height);
		display: flex;
		align-items: center;
		/* One spacing step everywhere (Trevor, 2026-10-16): the same inset from the screen's
		   top and sides as the board's margin, and between buttons, narrowing only on the
		   smallest phones so six buttons still fit at 320px. No dividing line: the dashed
		   outline shows the board's edge while arranging. */
		gap: var(--menu-gap);
		padding: var(--menu-inset) var(--menu-inset) 0;
	}
	/* Filled as a pinned heading is (Collapsible): with the backdrop itself, held still, so the
	   bar shows no edge and nothing shows through it; in a dialog, with the dialog's colour. */
	.held {
		position: sticky;
		top: 0;
		z-index: var(--z-raised);
		background: var(--pin-background);
		background-attachment: fixed;
	}
	/* Over a background, the toolbar's buttons get the reminder bank's backing, so they read
	   on any image (Trevor, 2026-10-18). Only the toolbar's own: the grim cover is a <dialog>
	   inside the toolbar, and its Player view's seats and buttons took this backing too (Trevor,
	   2026-10-31: dark boxes over every seat). */
	:global(.grimoire:has(> [data-board-picture]))
		.toolbar
		:global(
			button:not([data-variant='accent']):not([data-variant='danger']):not(
					[aria-pressed='true']
				):not(dialog *)
		) {
		background: var(--board-bar-background);
	}
	/* A count on a button's corner, so the button keeps its size. It sits inside the button,
	   since ⋯ is at the screen's edge and a count over its corner was cut off (Trevor,
	   2026-10-28). */
	.toolbar :global(.button:has(> .count)) {
		position: relative;
	}
	/* Solid, so the board's background never shows through; the day timer on the board has
	   the same fill and edge (Trevor, 2026-10-23). A hover still shows its wash. */
	.toolbar :global(.button[data-variant='quiet']:not(:hover):not([aria-pressed='true'])),
	.toolbar :global(.icon-button[data-outlined]:not([aria-pressed='true'])) {
		background: var(--surface);
	}
	/* Phones show the toolbar's icons only; wider screens add the words. */
	.toolbar :global(.tool-label) {
		display: none;
		white-space: nowrap;
	}
	@container beside (max-width: 719.98px) {
		.toolbar:not(.seating) :global(.button:has(.tool-label)) {
			min-width: var(--tap-target);
			padding: 0;
			gap: 0;
		}
	}
	@container beside (min-width: 720px) {
		.toolbar :global(.tool-label) {
			display: inline;
		}
	}
	@container beside (min-width: 720px) and (max-width: 843.98px) {
		.toolbar:has(> :global([data-in-toolbar])) :global(.button:has(.tool-label)) {
			min-width: var(--tap-target);
			padding: 0;
			gap: 0;
		}
		.toolbar:has(> :global([data-in-toolbar])) :global(.tool-label) {
			display: none;
		}
	}
	/* A computer's row has one more button at its end, the pane's own window (PaneWindowButton),
	   and words on it while the pane is out, so the others' words wait for that much more room. */
	@container beside (max-width: 779.98px) {
		.toolbar:not(.seating):has(> :global([data-pane-window])) :global(.button:has(.tool-label)) {
			min-width: var(--tap-target);
			padding: 0;
			gap: 0;
		}
		.toolbar:not(.seating):has(> :global([data-pane-window])) :global(.tool-label) {
			display: none;
		}
	}
	@container beside (max-width: 951.98px) {
		.toolbar:not(.seating):is(
				:has(> :global([data-pane-window='out'])),
				:has(> :global([data-pane-window])):has(> :global([data-in-toolbar]))
			)
			:global(.button:has(.tool-label)) {
			min-width: var(--tap-target);
			padding: 0;
			gap: 0;
		}
		.toolbar:not(.seating):is(
				:has(> :global([data-pane-window='out'])),
				:has(> :global([data-pane-window])):has(> :global([data-in-toolbar]))
			)
			:global(.tool-label) {
			display: none;
		}
	}
	@container beside (max-width: 1071.98px) {
		.toolbar:has(> :global([data-pane-window='out'])):has(> :global([data-in-toolbar]))
			:global(.button:has(.tool-label)) {
			min-width: var(--tap-target);
			padding: 0;
			gap: 0;
		}
		.toolbar:has(> :global([data-pane-window='out'])):has(> :global([data-in-toolbar]))
			:global(.tool-label) {
			display: none;
		}
	}
	/* Beside the pane there is one more button, which moves the panels (PanelMoveButton): the
	   words wait for its 52px too in each of the rows above, and what the pane also opens gives
	   way that much sooner. */
	@container beside (max-width: 771.98px) {
		.toolbar:not(.seating):has(> :global([data-move-panels])) {
			& :global(.button:has(.tool-label)) {
				min-width: var(--tap-target);
				padding: 0;
				gap: 0;
			}
			& :global(.tool-label) {
				display: none;
			}
		}
	}
	@container beside (max-width: 831.98px) {
		.toolbar:not(.seating):has(> :global([data-move-panels])):has(> :global([data-pane-window])) {
			& :global(.button:has(.tool-label)) {
				min-width: var(--tap-target);
				padding: 0;
				gap: 0;
			}
			& :global(.tool-label) {
				display: none;
			}
		}
	}
	@container beside (max-width: 895.98px) {
		.toolbar:not(.seating):has(> :global([data-move-panels])):has(> :global([data-in-toolbar])) {
			& :global(.button:has(.tool-label)) {
				min-width: var(--tap-target);
				padding: 0;
				gap: 0;
			}
			& :global(.tool-label) {
				display: none;
			}
		}
	}
	@container beside (max-width: 1003.98px) {
		.toolbar:not(.seating):has(> :global([data-move-panels])):is(
				:has(> :global([data-pane-window='out'])),
				:has(> :global([data-pane-window])):has(> :global([data-in-toolbar]))
			) {
			& :global(.button:has(.tool-label)) {
				min-width: var(--tap-target);
				padding: 0;
				gap: 0;
			}
			& :global(.tool-label) {
				display: none;
			}
		}
	}
	@container beside (max-width: 1123.98px) {
		.toolbar:not(.seating):has(> :global([data-move-panels])):has(
				> :global([data-pane-window='out'])
			):has(> :global([data-in-toolbar])) {
			& :global(.button:has(.tool-label)) {
				min-width: var(--tap-target);
				padding: 0;
				gap: 0;
			}
			& :global(.tool-label) {
				display: none;
			}
		}
	}
	/* With the words back, their buttons are a little tighter, which leaves the whole logo its
	   room on a 1280px screen. */
	@container beside (min-width: 772px) and (max-width: 959.98px) {
		.toolbar:not(.seating):has(> :global([data-move-panels])) :global(.button:has(.tool-label)) {
			padding-inline: var(--space-2);
		}
	}
	@container beside (max-width: 743.98px) {
		.toolbar:has(> :global([data-move-panels])):has(> :global([data-in-toolbar]))
			> :global([data-in-pane='script']) {
			display: none;
		}
	}
	@container beside (max-width: 683.98px) {
		.toolbar:has(> :global([data-move-panels])):has(> :global([data-in-toolbar])) {
			& > :global([data-in-pane='share']),
			& > :global([data-pane-window='beside']) {
				display: none;
			}
		}
	}
	/* No room for it at all beside the pane, in a browser window made very narrow. */
	@container beside (max-width: 499.98px) {
		.toolbar > :global([data-pane-window='beside']) {
			display: none;
		}
	}
	/* A tablet held upright: where the row would run past its end, what the pane beside it also
	   opens gives way, Script (its own view) and then Share (Session's Room). */
	@container beside (max-width: 479.98px) {
		.toolbar > :global([data-in-pane='script']) {
			display: none;
		}
		/* In a call, the timer's Start too: a press on its clock opens it with the rest. */
		.toolbar:has(> :global([data-in-toolbar])) :global([data-timer-run]) {
			display: none;
		}
		.toolbar:has(> :global([data-in-toolbar])) :global([data-timer-open] > .clock) {
			padding-inline: var(--space-1) var(--space-2);
		}
	}
	@container beside (max-width: 535.98px) {
		.toolbar:has(> :global([data-in-toolbar])) {
			gap: calc(0.25 * var(--menu-gap));
		}
	}
	/* The narrowest, a tablet 800 to 820 wide: the buttons touch, each still its full size. */
	@container beside (max-width: 439.98px) {
		.toolbar:has(> :global([data-in-toolbar])) {
			gap: 0;
		}
	}
	@container beside (max-width: 691.98px) {
		.toolbar:has(> :global([data-in-toolbar])) > :global([data-in-pane='script']) {
			display: none;
		}
	}
	@container beside (max-width: 631.98px) {
		.toolbar:has(> :global([data-in-toolbar])) > :global([data-in-pane='share']),
		.toolbar:has(> :global([data-in-toolbar])) > :global([data-pane-window='beside']) {
			display: none;
		}
	}
</style>
