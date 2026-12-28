<script lang="ts">
	import type { Snippet } from 'svelte';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import AppName from './AppName.svelte';

	/**
	 * A screen with the app's sign in the middle, what happened under it and the ways on under
	 * that, with no menu: the error screens (Trevor, 2026-12-27, "A: Full logo sign") and the
	 * maintenance screen (M190).
	 */
	interface Props {
		/** The screen's one `<h1>`. */
		heading: string;
		/** Covers the app rather than being the page. */
		cover?: boolean;
		testid?: string;
		/** What stands over the heading, in place of the logo with its moons swinging once. */
		mark?: Snippet;
		/** The lines under the heading. */
		children?: Snippet;
		/** The buttons, stacked, the main one first. */
		ways: Snippet;
		/** At the screen's foot. */
		foot?: Snippet;
	}

	let { heading, cover = false, testid, mark, children, ways, foot }: Props = $props();
	const titleId = $props.id();
</script>

<svelte:element
	this={cover ? 'div' : 'main'}
	class={['screen', { cover }]}
	role={cover ? 'region' : undefined}
	aria-labelledby={titleId}
	data-testid={testid}
>
	<div class="page" {@attach moreGlow}>
		<div class="column">
			{#if mark}
				{@render mark()}
			{:else}
				<div class="sign"><AppName moment="errorOpens" /></div>
			{/if}
			<div class="words">
				<h1 id={titleId}>{heading}</h1>
				{@render children?.()}
			</div>
			<div class="ways">{@render ways()}</div>
		</div>
		{@render foot?.()}
	</div>
</svelte:element>

<style>
	.screen {
		/* As the page it is as tall as the window, under an installed app's own bars. */
		height: 100%;
		background: radial-gradient(circle at 50% 40%, var(--surface-raised), var(--surface) 70%);
		color: var(--on-surface);
	}
	.cover {
		position: fixed;
		inset: 0;
		z-index: var(--z-popover);
		/* A dialog open beneath turns the rest of the page's presses off. */
		pointer-events: auto;
	}
	.page {
		display: grid;
		height: 100%;
		grid-template-rows: 1fr auto;
		justify-items: center;
		gap: var(--space-4);
		overflow-y: auto;
		padding: max(var(--space-5), env(safe-area-inset-top)) var(--space-5)
			max(var(--space-5), env(safe-area-inset-bottom));
	}
	.column {
		display: grid;
		align-self: center;
		justify-items: center;
		gap: var(--space-5);
		width: min(100%, calc(26 * var(--u)));
	}
	.sign {
		--logo-height: min(calc(9 * var(--u)), 22vh, 27vw);
		display: grid;
		justify-content: center;
		width: 100%;
	}
	h1 {
		margin: 0;
		color: var(--heading);
		font-size: 1.5rem;
		text-wrap: balance;
	}
	.words {
		display: grid;
		gap: var(--space-2);
		width: 100%;
		overflow-wrap: anywhere;
		text-align: center;
	}
	.words :global(p) {
		margin: 0;
	}
	.ways {
		display: grid;
		gap: var(--space-2);
		width: min(100%, calc(17 * var(--u)));
	}
</style>
