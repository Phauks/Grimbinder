<script lang="ts">
	import type { Snippet } from 'svelte';
	import { moreGlow } from '#lib/ui/more-glow.ts';

	/** One tab of a game's page, kept in place while another shows, scrolling on its own. */
	interface Props {
		label: string;
		shown: boolean;
		testid: string;
		/** Its width in pixels, for what is inside to say whether two columns fit. */
		width?: number;
		children: Snippet;
	}
	let { label, shown, testid, width = $bindable(0), children }: Props = $props();
</script>

<div
	class="panel"
	role="tabpanel"
	aria-label={label}
	hidden={!shown}
	data-testid={testid}
	bind:clientWidth={width}
	{@attach moreGlow}
>
	{@render children()}
</div>

<style>
	.panel {
		container-type: inline-size;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: var(--space-4);
	}
	.panel[hidden] {
		display: none;
	}
</style>
