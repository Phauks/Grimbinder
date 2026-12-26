<script lang="ts">
	/**
	 * Who made an imported character and where it came from, under its ability (Trevor,
	 * 2026-12-25, layout A), and everyone its Workshop item credits for it, by what they did
	 * (2026-12-26, plan M210).
	 */
	import { knownSite, knownSiteScript } from '#lib/core/connectors/known-sites.ts';
	import { CREDIT_WORKS } from '#lib/core/data/credits.ts';
	import type { CharacterCredit } from '#lib/core/data/types.ts';
	import CreditNames from '#lib/features/credits/CreditNames.svelte';
	import { creditText, workName } from '#lib/features/credits/credit-text.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	let { credit }: { credit: CharacterCredit } = $props();

	/** Everyone credited, by what they did, in the order of `CREDIT_WORKS`. */
	const made = $derived(
		CREDIT_WORKS.flatMap((work) => {
			const people = (credit.people ?? []).filter((other) => other.work === work);
			// Other work is named by what it was, so each kind is on its own.
			if (work === 'other') return people.map((one) => ({ work: creditText(one), people: [one] }));
			return people.length ? [{ work: workName(work, 'characters.'), people }] : [];
		})
	);

	/** The site's name as people know it, else its host. */
	const site = $derived(
		credit.page &&
			(knownSite(knownSiteScript(credit.page)?.item ?? '')?.name ??
				new URL(credit.page).hostname.replace(/^www\./, ''))
	);
</script>

{#if credit.by || credit.page || made.length}
	<p data-testid="character-credit">
		{#if credit.by}<span>{t('characters.madeBy', { name: credit.by })}</span>{/if}
		{#each made as { work, people }, i (i)}
			{#if credit.by || i > 0}<span aria-hidden="true">·</span>{/if}
			<span>{t('credits.by', { work })} <CreditNames {people} /></span>
		{/each}
		{#if (credit.by || made.length) && credit.page}<span aria-hidden="true">·</span>{/if}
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
