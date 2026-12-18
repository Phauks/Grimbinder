<script lang="ts">
	import type { Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { callSettings } from './call-settings.svelte.ts';
	import { gameCallOf } from './game-call.svelte.ts';
	import CallPanel from './CallPanel.svelte';
	import SpotlightFace from './SpotlightFace.svelte';

	/**
	 * The board, with the call's faces in a column on its right in the Beside the board view
	 * (Trevor, 2026-12-17: "a design with videos on the right side"). Any other view, or no call
	 * on, and the board is as it always was: no box of its own. Shared by the Storyteller's board
	 * and the player's Grim tab, so both look the same (Trevor, 2026-10-28).
	 */
	interface Props {
		children: Snippet;
		/**
		 * The board has its toolbar along its top (the Storyteller's): the column starts under
		 * it, so the whole top bar stays for controls (Trevor, 2026-12-17: "reserve the top bar
		 * area for controls so it doesn't overlap potential videos").
		 */
		toolbar?: boolean;
	}
	let { children, toolbar = false }: Props = $props();

	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);
	const shown = $derived(call?.on === true && callSettings.current.view === 'beside');
	/** Room for two faces across, as the mockup's laptop has it; one across on a phone. */
	const wide = new MediaQuery('min-width: 60rem', false);
</script>

{#if call && shown}
	<div class="beside" data-testid="call-beside">
		<div class="board">
			{@render children()}
			{#if !wide.current}<SpotlightFace {call} />{/if}
		</div>
		<aside class="faces" class:wide={wide.current} class:toolbar>
			<CallPanel {call} layout={wide.current ? 'column' : 'narrow'} />
		</aside>
	</div>
{:else}{@render children()}{/if}

<style>
	.beside {
		display: flex;
		block-size: 100%;
		min-block-size: 0;
	}
	.board {
		position: relative;
		flex: 1;
		min-inline-size: 0;
		display: flex;
		flex-direction: column;
	}
	.faces {
		flex: none;
		inline-size: calc(6 * var(--u));
		padding: var(--space-1);
		overflow-y: auto;
		border-inline-start: var(--border);
	}
	.faces.wide {
		inline-size: calc(20 * var(--u));
	}
	.faces.toolbar {
		margin-block-start: var(--board-toolbar-height);
	}
</style>
