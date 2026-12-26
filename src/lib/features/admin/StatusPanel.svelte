<script lang="ts">
	import { STATUS_URL } from '#lib/core/brand.ts';
	import {
		MAX_STATUS_NOTE,
		MAX_STATUS_TITLE,
		STATUS_PARTS,
		type Problem,
		type ProblemChange
	} from '#lib/core/status/status.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import DataTable from '#lib/ui/table/DataTable.svelte';
	import type { DataColumn } from '#lib/ui/table/data-column.ts';
	import { siteProblems } from './site-status-api.ts';

	/** The problems on the public status page (worker/status/), for an admin to say what happened. */

	let problems = $state.raw<Problem[]>();
	let failed = $state(false);
	let busy = $state(false);
	/** The one being written about, by when it began. */
	let from = $state<number>();
	let open = $state(false);
	let title = $state('');
	let note = $state('');
	const chosen = $derived(problems?.find((each) => each.from === from));

	const time = (at: number) =>
		intl.date(at, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
	const nameOf = ({ title, down }: Problem) =>
		title ??
		STATUS_PARTS.filter((part) => down.some((each) => each.part === part))
			.map((part) => t(`server.status.${part}`))
			.join(', ');

	type Column = 'what' | 'from' | 'to' | 'write';
	const columns: DataColumn<Column, Problem>[] = [
		{
			id: 'what',
			label: t('server.status.what'),
			rowHeader: true,
			width: 'minmax(0, 1fr)',
			value: nameOf
		},
		{
			id: 'from',
			label: t('server.status.from'),
			width: '9.5rem',
			secondLine: true,
			value: (row) => time(row.from)
		},
		{
			id: 'to',
			label: t('server.status.to'),
			width: '9.5rem',
			secondLine: true,
			value: (row) => (row.to ? time(row.to) : t('server.status.stillDown'))
		},
		{
			id: 'write',
			label: t('server.status.write'),
			hideLabel: true,
			flush: true,
			fixed: true,
			secondLine: true,
			underTools: true,
			width: 'var(--tap-target)',
			alwaysShown: true,
			noFilter: 'A button on each row.'
		}
	];

	siteProblems().then(
		(list) => (problems = list),
		() => {
			failed = true;
			toast(t('server.status.loadFailed'), t('reports.sendFailedDetail'));
		}
	);

	function write(problem: Problem) {
		from = problem.from;
		title = problem.title ?? '';
		note = '';
		open = true;
	}

	async function change(what: Omit<ProblemChange, 'problem'>): Promise<boolean> {
		if (from === undefined) return false;
		busy = true;
		try {
			problems = await siteProblems({ problem: from, ...what });
			return true;
		} catch {
			toast(t('server.status.changeFailed'), t('reports.sendFailedDetail'));
			return false;
		} finally {
			busy = false;
		}
	}

	const renamed = $derived(title.trim() !== (chosen?.title ?? ''));
	async function post() {
		const posted = await change({
			...(renamed && { title }),
			...(note.trim() && { note })
		});
		if (posted) open = false;
	}
</script>

<div class="tools">
	<Button variant="quiet" icon="openInNewTab" href={STATUS_URL as `https://${string}`}
		>{t('server.status.open')}</Button
	>
</div>
<DataTable
	label={t('server.status')}
	{columns}
	rows={problems ?? []}
	key={(row) => String(row.from)}
	fit="container"
	controls={false}
	pageSize={50}
	none={problems
		? { icon: 'status', text: t('none.problems') }
		: { text: t(failed ? 'server.status.loadFailed' : 'account.loading') }}
	testid="site-problems"
>
	{#snippet cell(row, column)}
		{#if column.id === 'write'}
			<IconButton
				icon="edit"
				label={t('server.status.writeAbout', { name: nameOf(row) })}
				onclick={() => write(row)}
			/>
		{:else}{columns.find((each) => each.id === column.id)?.value?.(row)}{/if}
	{/snippet}
</DataTable>

<Dialog bind:open title={t('server.status.write')} description={chosen && nameOf(chosen)}>
	<div class="form">
		<TextField
			label={t('server.status.title')}
			maxlength={MAX_STATUS_TITLE}
			disabled={busy}
			bind:value={title}
		/>
		<TextField
			label={t('server.status.note')}
			multiline
			rows={3}
			maxlength={MAX_STATUS_NOTE}
			disabled={busy}
			bind:value={note}
		/>
		{#if chosen?.notes?.length}
			<ul aria-label={t('server.status.notes')}>
				{#each chosen.notes as { at, text } (at)}
					<li>
						<div>
							<p class="muted">{time(at)}</p>
							<p class="text">{text}</p>
						</div>
						<DeleteButton
							label={t('server.status.remove', { time: time(at) })}
							disabled={busy}
							onclick={() => void change({ remove: at })}
						/>
					</li>
				{/each}
			</ul>
		{/if}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => void post()}
			disabled={busy || !(renamed || note.trim())}
			confirmLabel={t('server.status.post')}
		/>
	</div>
</Dialog>

<style>
	.tools {
		display: flex;
		justify-content: flex-end;
	}
	.form {
		display: grid;
		gap: var(--space-4);
	}
	ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-2);
		padding-block: var(--space-2);
		border-top: var(--card-border);
	}
	p {
		margin: 0;
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	.text {
		overflow-wrap: anywhere;
		white-space: pre-line;
	}
</style>
