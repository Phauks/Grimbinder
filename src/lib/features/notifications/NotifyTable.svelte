<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * Notification rows (NotifyRow) under a heading for each way of notifying (Trevor, 2026-12-28:
	 * columns, as there may be more than the app's own later). Its names stay in view while the
	 * rows scroll.
	 */
	interface Props {
		/** Why switches are off here, such as a browser that blocks notifications. */
		note?: string;
		children: Snippet;
	}
	let { note, children }: Props = $props();
</script>

<div class="notify-table">
	<div class="notify-columns head">
		<span class="note" role="status">{note}</span>
		<span class="channel" aria-hidden="true">{t('notifications.app')}</span>
	</div>
	{@render children()}
</div>

<style>
	/* A name, a column for each way of notifying, and room for a row's gear. */
	.notify-table :global(.notify-columns) {
		display: grid;
		grid-template-columns: minmax(0, 1fr) calc(1.5 * var(--tap-target)) var(--tap-target);
		align-items: center;
		column-gap: var(--space-1);
	}
	.head {
		position: sticky;
		top: var(--pin-top, 0);
		z-index: var(--z-pinned);
		min-height: calc(2 * var(--u));
		padding-block: var(--space-1);
		background: var(--dialog-background);
		border-bottom: 1px solid var(--border);
		font-size: 0.85rem;
		color: var(--on-surface-muted);
	}
	.channel {
		text-align: center;
		font-family: var(--font-control);
	}
</style>
