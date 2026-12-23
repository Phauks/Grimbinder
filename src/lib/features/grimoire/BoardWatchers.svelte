<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';

	/** Who watches the view-only grimoire (Trevor, 2026-10-22): an eye and how many. */
	let { count }: { count: number } = $props();
</script>

<span
	class="watchers"
	role="status"
	aria-label={t('room.watching', { count })}
	data-testid="board-watchers"
	><Icon name="watchers" /><span aria-hidden="true"><CountBadge {count} /></span></span
>

<style>
	.watchers {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		font-family: var(--font-control);
		font-size: 0.9rem;
		color: var(--on-surface-muted);
	}
</style>
