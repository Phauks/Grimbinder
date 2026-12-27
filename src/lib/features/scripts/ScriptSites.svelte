<script lang="ts">
	import WorkshopOffers from '#lib/features/workshop/WorkshopOffers.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { libraryConnectors } from './library-connectors.svelte.ts';

	/**
	 * The script sites people can add, each a Workshop connector with its own Add button: Search's
	 * empty list, and "Add a script site" in Choose a script (Trevor, 2026-12-24, picked "A:
	 * Offered in the list"). No site is built in, so this is how the first one is found.
	 */

	const added = $derived(new Set(libraryConnectors.list.map((c) => c.item)));
</script>

<div class="sites" data-testid="script-sites">
	<header>
		<span class="big"><Icon name="connector" /></span>
		<div>
			<h2>{t('scripts.sites.title')}</h2>
			<p>{t('scripts.sites.about')}</p>
		</div>
	</header>
	<WorkshopOffers kind="connector" {added} none={t('none.connectors')} />
</div>

<style>
	.sites {
		display: grid;
		align-content: start;
		min-width: 0;
	}
	header {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding-block: var(--space-3);
	}
	.big {
		display: grid;
		font-size: 2.5rem;
		color: var(--on-surface-muted);
	}
	h2 {
		margin: 0;
		font-size: 1.25rem;
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
