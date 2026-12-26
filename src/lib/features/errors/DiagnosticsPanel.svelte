<script lang="ts">
	import { onMount } from 'svelte';
	import type { MessageKey } from '#lib/i18n/catalog.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Panel from '#lib/ui/layout/Panel.svelte';
	import { reportWithDiagnostics } from './report-with-diagnostics.ts';
	import type { DiagnosticSection } from './diagnostics.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { diagnosticsView, refreshDiagnostics } from './diagnostics-view.svelte.ts';
	import { errorLog } from './report.svelte.ts';

	// Gathered on this device when the page opens; nothing is sent unless the person taps Report.

	const diagnostics = $derived(diagnosticsView.current);
	const label = (key: MessageKey) => (t as (key: MessageKey) => string)(key);

	onMount(refreshDiagnostics);

	// Each part opens and closes from its heading, remembered on this device (Trevor, 2026-11-16).
	const KEY = 'diagnostics-';

	// The app's own parts beside the problems, what the device says beside them where there's room.
	const FIRST = ['build', 'app', 'storage'];
	const sections = $derived(diagnostics?.sections ?? []);
</script>

{#snippet part(section: DiagnosticSection)}
	<div class="part">
		<!-- The settings are one long line, wanted in the copy far more than on the screen. -->
		<PageSection
			title={label(section.title)}
			collapsible
			storageKey="{KEY}{section.id}"
			defaultOpen={section.id !== 'settings'}
		>
			<dl data-section={section.id}>
				{#each section.rows as row (row.label)}
					<dt>{label(row.label)}</dt>
					<dd>
						{#if row.href}
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external GitHub link -->
							<a href={row.href} target="_blank" rel="noopener">{row.value}</a>
						{:else}
							{row.value}
						{/if}
					</dd>
				{/each}
			</dl>
		</PageSection>
	</div>
{/snippet}

<div data-testid="diagnostics" aria-busy={!diagnostics}>
	<Panel first>
		<div class="part">
			<PageSection
				title={t('errors.diag.problems')}
				collapsible
				storageKey="{KEY}problems"
				count={errorLog.entries.length}
			>
				<p>
					{errorLog.entries.length === 0
						? t('common.none')
						: t('errors.diag.problemCount', { count: errorLog.entries.length })}
				</p>
				<div class="row">
					<Button variant="accent" icon="report" onclick={() => void reportWithDiagnostics()}
						>{t('errors.diag.report')}</Button
					>
					<Button
						variant="quiet"
						disabled={errorLog.entries.length === 0}
						onclick={() => errorLog.showDetails()}>{t('errors.details')}</Button
					>
				</div>
			</PageSection>
		</div>
		{#each sections.filter((s) => FIRST.includes(s.id)) as section (section.id)}
			{@render part(section)}
		{/each}
		{#snippet second()}
			{#each sections.filter((s) => !FIRST.includes(s.id)) as section (section.id)}
				{@render part(section)}
			{/each}
		{/snippet}
	</Panel>
</div>

<style>
	/* A part that opens and closes brings its own inset in the panel. */
	.part {
		padding: var(--space-2) var(--panel-inset) var(--space-3);
	}
	p {
		margin: 0 0 var(--space-2);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
	}
	dl {
		display: grid;
		grid-template-columns: minmax(8rem, max-content) 1fr;
		gap: var(--space-1) var(--space-3);
		margin: 0;
		font-size: 0.85rem;
	}
	dt {
		color: var(--on-surface-muted);
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	dd a {
		color: inherit;
	}
</style>
