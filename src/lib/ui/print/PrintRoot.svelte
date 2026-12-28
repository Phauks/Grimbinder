<script lang="ts" module>
	/**
	 * Prints what a `PrintRoot` holds, and nothing else on screen. `page` is the paper and margins
	 * for the browser's print dialog, which only CSS can set; `title` names a file saved from it.
	 * Resolves once the dialog closes.
	 */
	export function printPage({ title, page }: { title: string; page: string }): Promise<void> {
		const style = document.createElement('style');
		style.textContent = `@page { ${page} }`;
		document.head.append(style);
		document.documentElement.classList.add('printing');
		const before = document.title;
		document.title = title;
		return new Promise((resolve) => {
			const done = () => {
				document.documentElement.classList.remove('printing');
				document.title = before;
				style.remove();
				resolve();
			};
			window.addEventListener('afterprint', done, { once: true });
			window.print();
		});
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * What is being printed: drawn off screen at the end of <body>, so print CSS can hide
	 * everything else. Rendered only while something prints (`printPage`).
	 */
	interface Props {
		/** It is being pictured for a file, so it must be visible to the copy. */
		capturing?: boolean;
		root?: HTMLElement;
		children: Snippet;
	}
	let { capturing = false, root = $bindable(), children }: Props = $props();

	function toBody(node: HTMLElement) {
		document.body.append(node);
		return { destroy: () => node.remove() };
	}
</script>

<div class="print-root" class:capturing bind:this={root} use:toBody>{@render children()}</div>

<style>
	/* Off screen while it is drawn; only the printed page shows it. */
	@media screen {
		.print-root {
			position: fixed;
			top: 0;
			left: -300vw;
			visibility: hidden;
		}
		/* Still off screen, but a copy of a hidden page is blank. */
		.print-root.capturing {
			visibility: visible;
		}
	}
	@media print {
		:global(html.printing body > *:not(.print-root)) {
			display: none !important;
		}
		/*
		 * The theme's backdrop (base.css) is fixed, so it is printed under every page, and its
		 * dark showed as a line along the sheet's top and left edges (Trevor, 2026-10-30).
		 */
		:global(html.printing body::before) {
			display: none !important;
		}
		/* A dark theme sets color-scheme: dark on <html>, which paints the page margins black. */
		:global(html.printing),
		:global(html.printing body) {
			color-scheme: light !important;
			background: var(--print-paper) !important;
		}
	}
</style>
