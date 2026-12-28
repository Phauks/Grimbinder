<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import Popover from '#lib/ui/primitives/Popover.svelte';

	/**
	 * The drop-downs a page's bar has no room for (Page's `toolbar`: three controls at most),
	 * behind one button that counts how many are set. Its words are "More" and never "Filters", which
	 * a table's own button for its columns says on a phone.
	 */
	interface Props {
		/** How many of them narrow the list now. */
		count: number;
		children: Snippet;
	}
	let { count, children }: Props = $props();

	let open = $state(false);
	let anchor = $state<HTMLElement>();
</script>

<span class="more-filters" data-testid="more-filters" bind:this={anchor}>
	<Button
		variant="quiet"
		icon="filter"
		aria-label={`${t('table.moreFilters')}: ${count}`}
		aria-haspopup="dialog"
		aria-expanded={open}
		onclick={() => (open = !open)}
	>
		<span class="face"><span class="word">{t('common.more')}</span><CountBadge {count} /></span>
	</Button>
</span>
<Popover bind:open {anchor} title={t('table.moreFilters')} placement="bottom-end" wide>
	<div class="filters">{@render children()}</div>
</Popover>

<style>
	.more-filters {
		display: grid;
		flex: none;
	}
	.face {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}
	/* On a phone it shares the search box's row. */
	@media (max-width: 40rem) {
		.word {
			display: none;
		}
	}
	.filters {
		display: grid;
		gap: var(--space-3);
		min-width: min(18rem, 70vw);
	}
</style>
