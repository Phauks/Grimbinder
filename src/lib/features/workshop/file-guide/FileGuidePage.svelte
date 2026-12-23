<script lang="ts">
	import { resolve } from '$app/paths';
	import { FILE_GUIDES } from '#lib/core/workshop/file-guide/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import { kindIcon } from '../workshop-text.ts';
	import { GUIDE_GROUPS } from './groups.ts';

	/**
	 * The File guide (Trevor, 2026-12-22, option A: "Its own File guide page"): every kind of file
	 * the Workshop takes, each opening its own page (`KindGuidePage`).
	 */
</script>

<Page title={t('workshop.guide.title')}>
	{#snippet subtitle()}{t('workshop.guide.about')}{/snippet}
	{#each GUIDE_GROUPS as group (group.title)}
		<PageSection title={t(group.title)}>
			<ul class="cards">
				{#each group.kinds as kind (kind)}
					<li>
						<a class="card" href={resolve('/workshop/guide/[kind]', { kind })}>
							<span class="icon"><Icon name={kindIcon(kind)} /></span>
							<span class="name">{t(`workshop.kinds.${kind}`)}</span>
							<span class="line">{FILE_GUIDES[kind].about}</span>
						</a>
					</li>
				{/each}
			</ul>
		</PageSection>
	{/each}
</Page>

<style>
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.card {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		grid-template-rows: auto 1fr;
		column-gap: var(--space-3);
		height: 100%;
		min-height: var(--tap-target);
		padding: var(--space-3);
		border: var(--card-border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		color: inherit;
		text-decoration: none;
	}
	.icon {
		grid-row: span 2;
		font-size: 1.4em;
		color: var(--heading);
	}
	.name {
		color: var(--heading);
		letter-spacing: 0.04em;
	}
	.line {
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
</style>
