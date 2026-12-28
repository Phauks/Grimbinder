<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { SvelteSet } from 'svelte/reactivity';
	import { CODE_LENGTH } from '#lib/core/protocol/account/account-protocol.ts';
	import { adminCode, CodeRefused } from '#lib/features/account/admin-code.svelte.ts';
	import AdminCode from '#lib/features/account/AdminCode.svelte';
	import {
		compareCopy,
		listCopies,
		restoreCopy,
		takeCopy
	} from '#lib/features/account/admin-copies-api.ts';
	import type {
		CopyReason,
		RestoreProblem,
		RestoreResult,
		ServerCopy
	} from '#lib/core/protocol/account/admin-copies-protocol.ts';
	import { locale, t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import type { ColumnFilter } from '#lib/ui/table/column-filter.ts';
	import DataTable from '#lib/ui/table/DataTable.svelte';
	import type { DataColumn } from '#lib/ui/table/data-column.ts';
	import { adminStatus } from './admin-status.svelte.ts';
	import CopyHealthLine from './CopyHealthLine.svelte';
	import { canPutBack, copyRows, restoreRequest, type CopyRow } from './copy-rows.ts';

	/**
	 * The nightly copies: choose one, tick what is missing and put it back. A restore only adds
	 * (docs/server-copies.md).
	 */

	let copies = $state.raw<ServerCopy[]>([]);
	let chosen = $state<string>();
	let rows = $state.raw<CopyRow[]>([]);
	let filters = $state<Partial<Record<Column, ColumnFilter>>>({});
	const ticked = new SvelteSet<string>();
	let busy = $state(true);
	let confirmOpen = $state(false);
	let replace = $state(false);
	/** Whether putting back asks for a code of the second step, and the one typed. */
	let codeAsked = $state(false);
	let code = $state('');
	let result = $state.raw<RestoreResult>();
	let resultOpen = $state(false);

	const time = $derived(
		new Intl.DateTimeFormat(locale.current, { dateStyle: 'medium', timeStyle: 'short' })
	);
	const REASONS = {
		nightly: 'server.copies.nightly',
		asked: 'server.copies.asked',
		'before-restore': 'server.copies.beforeRestore'
	} as const satisfies Record<CopyReason, string>;
	const PROBLEMS = {
		'email-taken': 'server.copies.emailTaken',
		closed: 'server.copies.closed',
		'no-author': 'server.copies.noAuthor',
		'not-in-copy': 'server.copies.notInCopy'
	} as const satisfies Record<RestoreProblem, string>;
	const KINDS = {
		account: 'server.copies.account',
		item: 'server.copies.item',
		report: 'server.copies.report',
		games: 'server.copies.games'
	} as const satisfies Record<CopyRow['kind'], string>;

	const options = $derived(
		copies.map((copy) => ({
			value: copy.id,
			label: time.format(copy.at),
			description: t(REASONS[copy.reason])
		}))
	);
	const shown = $derived(copies.find((copy) => copy.id === chosen));
	const nameOf = (row: CopyRow) =>
		row.kind === 'games' ? t('server.copies.gamesGone', { count: row.count ?? 0 }) : row.name;
	const stateOf = (row: CopyRow) =>
		t(row.state === 'gone' ? 'server.copies.gone' : 'server.copies.here');
	const picked = $derived(rows.filter((row) => ticked.has(row.key)));
	/** Only an account still here has documents a restore could change. */
	const canReplace = $derived(picked.some((r) => r.kind === 'account' && r.state === 'here'));
	const nameFor = (id: string) => {
		const row = rows.find((r) => r.id === id);
		return row ? nameOf(row) : id;
	};

	type Column = 'select' | 'what' | 'kind' | 'now';
	const columns: DataColumn<Column, CopyRow>[] = [
		{
			id: 'select',
			label: t('settings.storageSelect'),
			hideLabel: true,
			flush: true,
			fixed: true,
			width: 'var(--tap-target)',
			alwaysShown: true,
			noFilter: 'A tick box per row, for choosing what to put back.'
		},
		{
			id: 'what',
			label: t('server.copies.what'),
			rowHeader: true,
			width: 'minmax(0, 64fr)',
			filterKind: 'text',
			value: nameOf
		},
		{
			id: 'kind',
			label: t('server.copies.kind'),
			width: 'minmax(6.5rem, 20fr)',
			wide: true,
			value: (row) => t(KINDS[row.kind])
		},
		{ id: 'now', label: t('server.copies.now'), width: 'minmax(5.5rem, 16fr)', value: stateOf }
	];

	async function open(id: string | undefined) {
		chosen = id;
		ticked.clear();
		rows = id ? copyRows(await compareCopy(id)) : [];
	}

	/** Runs `work` with the controls off, saying `failed` when it fails. */
	async function run(failed: 'loadFailed' | 'takeFailed' | 'failed', work: () => Promise<void>) {
		busy = true;
		try {
			await work();
		} catch (error) {
			const why = error instanceof CodeRefused ? error.message : t('reports.sendFailedDetail');
			toast(t(`server.copies.${failed}`), why);
		} finally {
			busy = false;
		}
	}

	const choose = (id: string) => run('loadFailed', () => open(id));
	const take = () =>
		run('takeFailed', async () => {
			const copy = await takeCopy();
			copies = [copy, ...copies];
			// The warning and the menu's count follow; without an answer they wait for the next.
			void adminStatus.refresh().catch(() => undefined);
			await open(copy.id);
			toast(t('server.copies.taken'));
		});
	const putBack = () =>
		run('failed', async () => {
			if (!chosen) return;
			const asked = restoreRequest(picked, canReplace && replace);
			result = await restoreCopy(chosen, asked, codeAsked ? code : undefined);
			resultOpen = result.problems.length > 0 || result.withoutUsername.length > 0;
			if (!resultOpen) toast(t('server.copies.done'));
			copies = await listCopies();
			await open(chosen);
		});

	$effect(() => {
		void run('loadFailed', async () => {
			copies = await listCopies();
			await open(copies[0]?.id);
		});
	});
</script>

<CopyHealthLine>
	<Button icon="save" disabled={busy} onclick={() => void take()}>{t('server.copies.take')}</Button>
</CopyHealthLine>
<div class="tools">
	<Select
		label={t('server.copies.copy')}
		value={chosen}
		{options}
		disabled={busy || copies.length === 0}
		placeholder={t('common.none')}
		onChange={choose}
	/>
	<Button
		variant="accent"
		icon="restore"
		disabled={busy || picked.length === 0}
		onclick={() => {
			replace = false;
			code = '';
			codeAsked = adminCode.needed();
			confirmOpen = true;
		}}>{t('server.copies.putBack')}</Button
	>
</div>
<DataTable
	label={t('server.copies.copy')}
	{columns}
	{rows}
	key={(row) => row.key}
	bind:columnFilters={filters}
	controls={false}
	pageSize={50}
	none={{ icon: 'data', text: t('none.copies') }}
	testid="server-copy"
>
	{#snippet cell(row, column)}
		{#if column.id === 'select'}
			<label class="pick">
				<input
					type="checkbox"
					aria-label={t('server.copies.select', { name: nameOf(row) })}
					checked={ticked.has(row.key)}
					disabled={busy || !canPutBack(row)}
					onchange={(event) =>
						event.currentTarget.checked ? ticked.add(row.key) : ticked.delete(row.key)}
				/>
			</label>
		{:else if column.id === 'what'}<span class="name">{nameOf(row)}</span>
		{:else if column.id === 'kind'}{t(KINDS[row.kind])}
		{:else}<span class:gone={row.state === 'gone'}>{stateOf(row)}</span>{/if}
	{/snippet}
</DataTable>

<ConfirmDialog
	bind:open={confirmOpen}
	title={t('server.copies.confirmTitle')}
	description={t('server.copies.confirmText', { date: shown ? time.format(shown.at) : '' })}
	disabled={busy || (codeAsked && code.length < CODE_LENGTH)}
	onConfirm={() => void putBack()}
>
	<ul class="names" {@attach moreGlow}>
		{#each picked as row (row.key)}<li>{nameOf(row)}</li>{/each}
	</ul>
	<Toggle
		label={t('server.copies.replace')}
		description={t('server.copies.replaceHelp')}
		checked={canReplace && replace}
		disabled={!canReplace}
		onChange={(on) => (replace = on)}
	/>
	{#if codeAsked}<AdminCode bind:value={code} />{/if}
</ConfirmDialog>

<Dialog bind:open={resultOpen} title={t('server.copies.notBack')}>
	<ul class="names" {@attach moreGlow}>
		{#each result?.problems ?? [] as { id, problem } (id)}
			<li>{nameFor(id)}: {t(PROBLEMS[problem])}</li>
		{/each}
		{#each result?.withoutUsername ?? [] as id (id)}
			<li>{nameFor(id)}: {t('server.copies.withoutUsername')}</li>
		{/each}
	</ul>
</Dialog>

<style>
	.tools {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--space-3);
	}
	.pick {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 100%;
		min-height: var(--tap-target);
		cursor: pointer;
	}
	input[type='checkbox'] {
		width: 1.2em;
		height: 1.2em;
		margin: 0;
		accent-color: var(--accent);
	}
	.name,
	.names li {
		overflow-wrap: anywhere;
	}
	.names {
		margin: 0;
		max-height: 40vh;
		overflow: auto;
	}
	.gone {
		font-weight: bold;
	}
</style>
