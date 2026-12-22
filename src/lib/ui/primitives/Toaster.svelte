<script lang="ts">
	import { Toast, Toaster } from '@ark-ui/svelte/toast';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { Snippet } from 'svelte';
	import { toaster } from './toaster.ts';

	interface Props {
		/** Draws a toast's words, so a feature can turn names in them into badges: its own `badge`s, if any. */
		describe?: Snippet<[string, Snippet<[string]>?]>;
	}

	let { describe }: Props = $props();
</script>

<Toaster {toaster}>
	{#snippet children(toast)}
		<Toast.Root>
			<div class="text">
				<Toast.Title
					>{#if describe}{@render describe(`${toast().title}`, toast().meta?.badge)}{:else}{toast()
							.title}{/if}</Toast.Title
				>
				{#if toast().description}<Toast.Description
						>{#if describe}{@render describe(`${toast().description}`)}{:else}{toast()
								.description}{/if}</Toast.Description
					>{/if}
			</div>
			{#if toast().action}<Toast.ActionTrigger>{toast().action?.label}</Toast.ActionTrigger>{/if}
			<Toast.CloseTrigger aria-label="Dismiss"><Icon name="close" /></Toast.CloseTrigger>
		</Toast.Root>
	{/snippet}
</Toaster>

<style>
	:global([data-scope='toast'][data-part='group']) {
		z-index: var(--z-toast);
	}
	:global([data-scope='toast'][data-part='root']) {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: min(calc(100vw - 2 * var(--space-4)), calc(24 * var(--u)));
		padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4);
		border-radius: var(--card-radius);
		background: var(--toast-background);
		color: var(--toast-color);
		box-shadow: var(--shadow);
		translate: var(--x) var(--y);
		scale: var(--scale);
		z-index: var(--z-index);
		height: var(--height);
		opacity: var(--opacity);
		will-change: translate, opacity, scale;
		transition:
			translate var(--duration-normal),
			scale var(--duration-normal),
			opacity var(--duration-normal),
			height var(--duration-normal);
	}
	:global([data-scope='toast'][data-part='title']) {
		font-weight: 600;
	}
	:global([data-scope='toast'][data-part='action-trigger']) {
		flex: none;
		min-height: var(--tap-target);
		padding: 0 var(--space-3);
		border: 1px solid currentcolor;
		border-radius: var(--button-radius);
		/* Not `background: none`: that would reset the shared hover tint (base.css). */
		background-color: transparent;
		color: inherit;
		font: var(--button-font);
		cursor: pointer;
	}
	:global([data-scope='toast'][data-part='close-trigger']) {
		display: grid;
		place-items: center;
		flex: none;
		padding: 0;
		margin-left: auto;
		border: 0;
		/* Not `background: none`: that would reset the shared hover tint (base.css). */
		background-color: transparent;
	}
	.text {
		flex: 1;
		padding: var(--space-2) 0;
	}
</style>
