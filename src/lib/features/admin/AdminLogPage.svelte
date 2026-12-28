<script lang="ts">
	import { resolve } from '$app/paths';
	import { sourceOf, type LogLine, type LogSource } from '#lib/core/protocol/admin/act-protocol.ts';
	import { adminAccess } from '#lib/features/account/admin-access.svelte.ts';
	import AdminGate from '#lib/features/account/AdminGate.svelte';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import DataTable from '#lib/ui/table/DataTable.svelte';
	import type { ColumnFilter } from '#lib/ui/table/column-filter.ts';
	import type { DataColumn } from '#lib/ui/table/data-column.ts';
	import { loadLog } from './act-api.ts';
	import { aboutWords, byWords, doneWords, nameWords, sourceWords, whyWords } from './act-words.ts';

	// Admin log, at /admin-log (Trevor, 2026-12-27: "log all admin actions and sources (user, api,
	// etc)"): the last year, the newest first. A row opens what the narrow table leaves out. One
	// table whose columns filter, with no tabs over it (Trevor, 2026-12-27: "why not a table
	// instead of the different tabs").

	const access = $derived(adminAccess.current);
	let lines = $state.raw<LogLine[]>();
	/** It didn't come, and there is none to show. */
	let failed = $state(false);
	let shown = $state.raw<LogLine>();
	/** `/admin-log#<name>`, from the Team page, shows what that admin did. */
	const linked = decodeURIComponent(location.hash.slice(1));
	let columnFilters = $state<Partial<Record<Column, ColumnFilter>>>(
		linked ? { by: { kind: 'pick', values: [linked] } } : {}
	);

	async function refresh() {
		try {
			lines = (await loadLog()).lines;
			failed = false;
		} catch {
			if (lines) toast(t('admin-log.loadFailed'), t('reports.sendFailedDetail'));
			else failed = true;
		}
	}
	$effect(() => {
		if (access === 'open') void refresh();
	});

	const ICON: Record<LogSource, IconSlot> = { person: 'profile', key: 'api', app: 'settings' };
	const none = $derived(t('common.none'));
	const day = (at: number) => intl.date(at, { day: 'numeric', month: 'short' });
	const time = (at: number) => intl.date(at, { hour: 'numeric', minute: '2-digit' });

	const WORDS = { what: doneWords, by: byWords, about: aboutWords, why: whyWords };
	/** The key a change came with, by its name, or that a moderator made it. */
	const detailOf = (line: LogLine): string[] => [
		...(sourceOf(line) === 'key' && line.key ? [line.key] : []),
		...(line.moderator ? [t('team.role.moderator')] : [])
	];

	type Column = 'what' | 'by' | 'source' | 'about' | 'why' | 'when';
	const columns = $derived<DataColumn<Column, LogLine>[]>([
		{
			id: 'what',
			label: t('admin-log.what'),
			rowHeader: true,
			flush: true,
			width: 'minmax(8rem, 20fr)',
			value: doneWords
		},
		{
			id: 'by',
			label: t('admin-log.by'),
			flush: true,
			width: 'minmax(5.5rem, 14fr)',
			secondLine: true,
			filterKind: 'pick',
			value: byWords
		},
		{
			id: 'source',
			label: t('admin-log.source'),
			flush: true,
			width: 'minmax(6.5rem, 17fr)',
			secondLine: true,
			filterKind: 'pick',
			// Both, so the filter offers every key's changes and one key's.
			value: (line) => [sourceWords(line), ...detailOf(line)]
		},
		{
			id: 'about',
			label: t('reports.about'),
			flush: true,
			width: 'minmax(5.5rem, 18fr)',
			filterKind: 'text',
			wide: true,
			value: aboutWords
		},
		{
			id: 'why',
			label: t('admin-log.why'),
			flush: true,
			width: 'minmax(6rem, 23fr)',
			filterKind: 'text',
			wide: true,
			wider: true,
			value: whyWords
		},
		{
			id: 'when',
			label: t('admin-log.when'),
			flush: true,
			width: 'minmax(4.75rem, 9fr)',
			secondLine: true,
			filterKind: 'text',
			value: (line) => intl.date(line.at)
		}
	]);
</script>

{#snippet cameFrom(line: LogLine)}
	<span class="from">
		<span class="icon"><Icon name={ICON[sourceOf(line)]} /></span>
		<span class="names"
			><span>{sourceWords(line)}</span>{#each detailOf(line) as name (name)}<span class="muted"
					>{name}</span
				>{/each}</span
		>
	</span>
{/snippet}

<Page title={t('admin-log.title')}>
	{#snippet actions()}
		<IconButton
			icon="refresh"
			label={t('errors.diag.refresh')}
			disabled={access !== 'open'}
			onclick={() => void refresh()}
		/>
	{/snippet}
	<AdminGate text={t('admin-log.adminsOnly')} {failed} onRetry={() => void refresh()}>
		<DataTable
			label={t('admin-log.title')}
			{columns}
			rows={lines ?? []}
			key={(line) => String(line.id)}
			narrow="hide"
			fit="container"
			hideKey="admin-log"
			bind:columnFilters
			pageSize={50}
			none={lines ? { icon: 'day', text: t('none.entries') } : { text: t('account.loading') }}
			testid="admin-log"
		>
			{#snippet cell(line, column)}
				<button
					type="button"
					class="open"
					tabindex={column.id === 'what' ? undefined : -1}
					onclick={() => (shown = line)}
				>
					{#if column.id === 'source'}{@render cameFrom(line)}
					{:else if column.id === 'when'}
						<span class="names when"
							><span>{day(line.at)}</span><span class="muted">{time(line.at)}</span></span
						>
					{:else}
						{@const words = WORDS[column.id](line)}
						<span class:none={words === none}>{words}</span>
					{/if}
				</button>
			{/snippet}
		</DataTable>
	</AdminGate>
</Page>

<BottomSheet
	bind:open={() => shown !== undefined, (open) => (shown = open ? shown : undefined)}
	title={shown ? doneWords(shown) : ''}
>
	{#if shown}
		<dl data-testid="admin-log-entry">
			<dt>{t('admin-log.by')}</dt>
			<dd>{byWords(shown)}</dd>
			<dt>{t('admin-log.source')}</dt>
			<dd>{@render cameFrom(shown)}</dd>
			<dt>{t('admin-log.when')}</dt>
			<dd>{intl.date(shown.at, { dateStyle: 'full', timeStyle: 'short' })}</dd>
			<dt>{t('reports.about')}</dt>
			<dd>{aboutWords(shown)}</dd>
			<dt>{t('admin-log.why')}</dt>
			<dd>{whyWords(shown)}</dd>
			<dt>{t('admin-log.account')}</dt>
			<dd>
				{#if shown.account && shown.accountName !== null}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
					<a href={`${resolve('/accounts')}#${shown.account}`}
						>{nameWords(shown.accountName ?? null)}</a
					>
				{:else}{shown.account ? nameWords(null) : none}{/if}
			</dd>
			<dt>{t('admin-log.report')}</dt>
			<dd>
				{#if shown.report}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
					<a href={`${resolve('/reports')}#${shown.report}`}>#{shown.report}</a>
				{:else}{none}{/if}
			</dd>
		</dl>
	{/if}
</BottomSheet>

<style>
	.open {
		width: 100%;
		height: 100%;
		min-height: var(--tap-target);
		padding: var(--row-pad) 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		overflow-wrap: anywhere;
		cursor: pointer;
	}
	:global([data-testid='admin-log'] tr:has(.open:hover)) {
		background: var(--surface-hover);
	}
	.from {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: var(--space-2);
	}
	.icon {
		color: var(--heading);
		font-size: 1.25em;
		line-height: 1;
	}
	.names {
		display: grid;
	}
	.muted {
		font-size: 0.9em;
		color: var(--on-surface-muted);
	}
	.none {
		color: var(--on-surface-muted);
	}
	.when {
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	dl {
		margin: 0;
		display: grid;
		grid-template-columns: auto 1fr;
		align-items: start;
		gap: var(--space-2) var(--space-4);
	}
	dt {
		color: var(--on-surface-muted);
	}
	dd {
		margin: 0;
	}
</style>
