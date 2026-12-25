<script lang="ts">
	import type { RequestStatus } from '#lib/core/forum/forum.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { statusName } from './forum-text.ts';

	/** How far a request is. */
	let { status }: { status: RequestStatus } = $props();
</script>

<span class="pill" data-status={status}
	>{#if status === 'done'}<span class="tick"><Icon name="check" /></span>{/if}{statusName(
		status
	)}</span
>

<style>
	.pill {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		padding: 0.1em 0.7em;
		border: 1px solid var(--button-edge);
		border-radius: var(--radius-full);
		color: var(--on-surface-muted);
		font-size: 0.8rem;
		white-space: nowrap;
	}
	.pill[data-status='in-progress'],
	.pill[data-status='done'] {
		border-color: var(--accent-edge);
		color: var(--heading);
		font-weight: 600;
	}
	.pill[data-status='in-progress'] {
		background: var(--surface-selected);
	}
	.tick {
		display: inline-flex;
		--icon-size: 1em;
	}
</style>
