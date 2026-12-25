<script lang="ts">
	/**
	 * Who made an imported character and where it came from, under its ability (Trevor,
	 * 2026-12-25, layout A).
	 */
	import { knownSite, knownSiteScript } from '#lib/core/connectors/known-sites.ts';
	import type { CharacterCredit } from '#lib/core/data/types.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	let { credit }: { credit: CharacterCredit } = $props();

	/** The site's name as people know it, else its host. */
	const site = $derived(
		credit.page &&
			(knownSite(knownSiteScript(credit.page)?.item ?? '')?.name ??
				new URL(credit.page).hostname.replace(/^www\./, ''))
	);
</script>

{#if credit.by || credit.page}
	<p data-testid="character-credit">
		{#if credit.by}<span>{t('characters.madeBy', { name: credit.by })}</span>{/if}
		{#if credit.by && credit.page}<span aria-hidden="true">·</span>{/if}
		{#if credit.page}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- another site's page -->
			<a href={credit.page} target="_blank" rel="noopener noreferrer"
				>{t('characters.seeOnSite', { site: site ?? '' })}</a
			>
		{/if}
	</p>
{/if}

<style>
	p {
		display: flex;
		flex: none;
		flex-wrap: wrap;
		align-items: center;
		column-gap: var(--space-2);
		margin: 0;
		color: var(--on-surface-muted);
		overflow-wrap: anywhere;
	}
	a {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap-target);
	}
</style>
