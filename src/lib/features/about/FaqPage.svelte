<script lang="ts">
	import { resolve } from '$app/paths';
	import { reportWithDiagnostics } from '#lib/features/errors/report-with-diagnostics.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { faqGroups } from './faq.ts';
</script>

<!-- Its own page in the menu's App group, every answer open (Trevor, 2026-12-22, option A). -->
<Page title={t('shell.faq')}>
	<div class="cards">
		{#each faqGroups() as group (group.title)}
			<PageSection title={group.title} card>
				<dl>
					{#each group.questions as { question, answer } (question)}
						<div>
							<dt>{question}</dt>
							<dd>{answer}</dd>
						</div>
					{/each}
				</dl>
			</PageSection>
		{/each}
		<PageSection title={t('faq.else')} card>
			<p>{t('faq.else.answer')}</p>
			<div>
				<Button icon="report" onclick={() => void reportWithDiagnostics()}
					>{t('shell.submitFeedback')}</Button
				>
			</div>
			<ul>
				<li><a href={resolve('/features')}>{t('shell.navFeatures')}</a></li>
				<li><a href={resolve('/privacy')}>{t('shell.privacy')}</a></li>
				<li><a href={resolve('/terms')}>{t('shell.terms')}</a></li>
			</ul>
		</PageSection>
	</div>
</Page>

<style>
	/* Two columns where both have room to read, one on a phone. */
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
		gap: var(--space-4);
	}
	/* A card as tall as the one beside it keeps its heading's height. */
	.cards > :global(.card) {
		grid-template-rows: auto 1fr;
	}
	.cards :global(.body) {
		align-content: start;
	}
	dl {
		display: grid;
		gap: var(--space-4);
		margin: 0;
	}
	dt {
		margin-bottom: var(--space-1);
		font-size: 1.05rem;
		font-weight: 700;
		line-height: calc(1.3 * var(--line-spacing));
		color: var(--heading);
	}
	dd,
	p {
		margin: 0;
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	a {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap-target);
		color: var(--heading);
	}
</style>
