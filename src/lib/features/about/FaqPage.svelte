<script lang="ts">
	import { resolve } from '$app/paths';
	import { reportWithDiagnostics } from '#lib/features/errors/report-with-diagnostics.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Panel from '#lib/ui/layout/Panel.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import { faqAnchor, faqGroups } from './faq.ts';
	import SpeedTable from './SpeedTable.svelte';

	let touring = $state(false);
	const groups = $derived(faqGroups());
	/** Where the second column starts; the last word on asking us goes under it. */
	const half = $derived(Math.ceil(groups.length / 2));
</script>

{#snippet sections(shown: typeof groups)}
	{#each shown as group (group.title)}
		<PageSection title={group.title} card>
			<dl>
				{#each group.questions as { question, answer, speeds, more } (question)}
					<div id={decodeURIComponent(faqAnchor(question))}>
						<dt>{question}</dt>
						<dd>
							{answer}
							{#if speeds}<SpeedTable />{/if}
							{#if more}
								<div class="more">
									<Button variant="quiet" icon={more.icon} href={resolve(more.path)}
										>{more.label}</Button
									>
								</div>
							{/if}
						</dd>
					</div>
				{/each}
			</dl>
		</PageSection>
	{/each}
{/snippet}

<!-- Its own page in the menu's App group, every answer open (Trevor, 2026-12-22, option A). -->
<Page>
	<!-- Home offers it only until a first game (plan M223). -->
	{#snippet actions()}
		<IconButton
			icon="resume"
			label={t('tour.take')}
			onclick={() => (touring = true)}
			data-testid="take-tour"
		/>
	{/snippet}
	<Panel first>
		{@render sections(groups.slice(0, half))}
		{#snippet second()}
			{@render sections(groups.slice(half))}
			<PageSection title={t('faq.else')} card>
				<p>{t('faq.else.answer')}</p>
				<div>
					<Button icon="report" onclick={() => void reportWithDiagnostics()}
						>{t('shell.submitFeedback')}</Button
					>
				</div>
				<ul>
					<li><a href={resolve('/features')}>{t('showcase.title')}</a></li>
					<li><a href={resolve('/privacy')}>{t('shell.privacy')}</a></li>
					<li><a href={resolve('/terms')}>{t('shell.terms')}</a></li>
				</ul>
			</PageSection>
		{/snippet}
	</Panel>
</Page>
<LazyDialog load={() => import('#lib/features/tour/TourDialog.svelte')} bind:open={touring} />

<style>
	dl {
		display: grid;
		gap: var(--space-4);
		margin: 0;
	}
	/* A question opened from a link stops a little under the top of the screen. */
	dl > div {
		scroll-margin-top: var(--space-6);
	}
	dt {
		margin-bottom: var(--space-1);
		font-weight: 700;
		line-height: calc(1.3 * var(--line-spacing));
	}
	dd,
	p {
		margin: 0;
	}
	.more {
		padding-block-start: var(--space-2);
	}
	/* An answer can hold an address with no spaces, which breaks anywhere on a narrow screen. */
	dd {
		overflow-wrap: anywhere;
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
