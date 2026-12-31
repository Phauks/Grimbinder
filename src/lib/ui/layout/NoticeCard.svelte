<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';

	/**
	 * A card floating low over the board, for `PaneScreen`'s `notice`: it asks or offers one thing,
	 * moves nothing as it comes and goes, and always has a Close.
	 */
	interface Props {
		title: string;
		testid: string;
		onClose: () => void;
		children: Snippet;
		/** Buttons, at its bottom right. */
		actions?: Snippet;
	}
	let { title, testid, onClose, children, actions }: Props = $props();
	const id = $props.id();
</script>

<section class="card" aria-labelledby={id} data-testid={testid}>
	<div class="head">
		<h2 {id}>{title}</h2>
		<IconButton icon="close" label={t('common.close')} onclick={onClose} />
	</div>
	{@render children()}
	{#if actions}<div class="actions">{@render actions()}</div>{/if}
</section>

<style>
	.card {
		box-sizing: border-box;
		inline-size: min(100%, calc(26 * var(--u)));
		padding: var(--space-2) var(--space-3) var(--space-3);
		border: 0.0625rem solid var(--accent);
		border-radius: var(--card-radius);
		background: var(--surface-raised);
		color: var(--on-surface);
		box-shadow: var(--shadow);
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	h2 {
		margin: 0;
		color: var(--heading);
		font-family: var(--font-heading);
		font-size: 1.15rem;
	}
	.card > :global(p) {
		margin: 0 0 var(--space-3);
	}
	.actions {
		display: flex;
		justify-content: flex-end;
		gap: var(--space-2);
	}
</style>
