<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { reportDue } from '#lib/core/protocol/reports/report-rules.ts';
	import type { Report } from '#lib/core/protocol/reports/reports-protocol.ts';

	/** How long an admin has left to act on a report, for those the Terms put a limit on. */
	let { report }: { report: Report } = $props();

	const HOUR_MS = 60 * 60 * 1000;
	const left = $derived.by(() => {
		const due = reportDue(report);
		return due === undefined ? undefined : due - Date.now();
	});
</script>

{#if left === undefined}
	<span class="none">{t('reports.due.none')}</span>
{:else}
	<strong class="due">
		<Icon name="timer" />
		{#if left <= 0}{t('reports.due.late')}
		{:else if left < HOUR_MS}{t('reports.due.soon')}
		{:else}{t('reports.due.hours', { count: Math.floor(left / HOUR_MS) })}{/if}
	</strong>
{/if}

<style>
	.none {
		color: var(--on-surface-muted);
	}
	.due {
		display: inline-flex;
		align-items: center;
		gap: 0.35em;
		color: var(--heading);
		vertical-align: middle;
		white-space: nowrap;
	}
</style>
