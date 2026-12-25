<script lang="ts">
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';

	/**
	 * How a first game goes, on Home until this device has played or knows its player's name
	 * (first-visit.svelte.ts; Trevor, 2026-12-23).
	 */
	const steps = $derived([
		{
			what: t('shell.first.start'),
			how: t('shell.first.startHow', { createRoom: t('shell.navCreateRoom') })
		},
		{ what: t('shell.first.join'), how: t('shell.first.joinHow') },
		{ what: t('shell.first.pick'), how: t('shell.first.pickHow') }
	]);
</script>

<PageSection title={t('shell.first.title')} card>
	<div class="steps">
		<ol data-testid="first-visit">
			{#each steps as { what, how } (what)}
				<li><strong>{what}</strong> {how}</li>
			{/each}
		</ol>
	</div>
	<div class="more">
		<Button icon="preview" href={resolve('/features')}>{t('shell.first.see')}</Button>
		<Button variant="quiet" icon="faq" href={resolve('/faq')}>{t('shell.faq')}</Button>
	</div>
</PageSection>

<style>
	/* One under another in a column, side by side given the page's width. */
	.steps {
		container-type: inline-size;
	}
	ol {
		display: grid;
		/* A clear gap between steps of two lines each (e2e/stacked-blocks.e2e.ts). */
		gap: var(--space-4) var(--space-6);
		margin: 0;
		padding-inline-start: 1.4em;
		line-height: calc(1.5 * var(--line-spacing));
	}
	@container (min-width: 45rem) {
		ol {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	li::marker {
		color: var(--heading);
		font-family: var(--font-heading);
	}
	strong {
		display: block;
	}
	.more {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-top: var(--space-3);
	}
</style>
