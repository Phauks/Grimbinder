<script lang="ts">
	import { EnvironmentProvider } from '@ark-ui/svelte/environment';
	import type { Snippet } from 'svelte';
	import { setPortalTarget } from '#lib/ui/primitives/portal-target.ts';
	import type { PaneWindow } from './pane-window.svelte.ts';

	/**
	 * What a pane's own window holds (PaneWindowView): the pane over the whole window, its menus
	 * and dialogs opening there. Blank while the board is covered (coverPaneWindow).
	 */
	interface Props {
		doc: Document;
		own: PaneWindow;
		children: Snippet;
	}

	let { doc, own, children }: Props = $props();
	setPortalTarget(() => doc.body);
</script>

<EnvironmentProvider value={() => doc}>
	<div class="pane-window" inert={own.covered} data-testid="pane-window">
		{@render children()}
	</div>
	{#if own.covered}<div class="cover" data-testid="pane-window-cover"></div>{/if}
</EnvironmentProvider>

<style>
	/* The window's own height, not the board's, which the page's root carries. */
	:global(body:has(> .pane-window)) {
		--screen-height: 100dvh;
		overflow: hidden;
		margin: 0;
	}
	:global(html:has(> body > .pane-window)) {
		scrollbar-gutter: auto;
	}
	.pane-window {
		--pin-top: 0rem;
		--pin-background: var(--dialog-background, var(--surface));
		height: var(--screen-height);
		background: var(--dialog-background, var(--surface));
	}
	/* Over the pane and anything open from it. */
	.cover {
		position: fixed;
		inset: 0;
		z-index: calc(infinity);
		background: var(--surface);
	}
</style>
