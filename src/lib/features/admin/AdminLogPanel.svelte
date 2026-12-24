<script lang="ts">
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import DataTable, { type DataColumn } from '#lib/ui/table/DataTable.svelte';
	import { loadLog } from './act-api.ts';
	import type { LogLine } from './act-protocol.ts';
	import { aboutWords, doneWords, reasonWords } from './act-words.ts';

	/** What admins did in the last year, the newest first: who, about whom, and why. */

	let lines = $state.raw<LogLine[]>();
	let failed = $state(false);
	const time = (at: number) =>
		intl.date(at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
	const admin = (line: LogLine) => line.adminName ?? t('reports.about.gone');

	type Column = 'what' | 'about' | 'why' | 'admin' | 'when';
	const columns: DataColumn<Column, LogLine>[] = [
		{
			id: 'what',
			label: t('server.log.what'),
			rowHeader: true,
			width: 'minmax(9rem, 23fr)',
			value: doneWords
		},
		{
			id: 'about',
			label: t('reports.about'),
			width: 'minmax(6rem, 18fr)',
			secondLine: true,
			value: aboutWords
		},
		{
			id: 'why',
			label: t('server.log.why'),
			width: 'minmax(6rem, 30fr)',
			wide: true,
			value: whyWords
		},
		{
			id: 'admin',
			label: t('server.log.admin'),
			width: 'minmax(6rem, 12fr)',
			wider: true,
			value: admin
		},
		{
			id: 'when',
			label: t('server.log.when'),
			width: 'minmax(8.5rem, 17fr)',
			secondLine: true,
			value: (line) => time(line.at)
		}
	];
	function whyWords(line: LogLine): string {
		return line.reason ? `${reasonWords(line.rule)}: ${line.reason}` : reasonWords(line.rule);
	}

	$effect(() => {
		loadLog().then(
			(log) => (lines = log.lines),
			() => {
				failed = true;
				toast(t('server.log.loadFailed'), t('reports.sendFailedDetail'));
			}
		);
	});
</script>

<DataTable
	label={t('server.log')}
	{columns}
	rows={lines ?? []}
	key={(line) => String(line.id)}
	narrow="hide"
	fit="container"
	hideKey="admin-log"
	pageSize={50}
	none={lines
		? { icon: 'day', text: t('none.entries') }
		: { text: t(failed ? 'server.log.loadFailed' : 'account.loading') }}
	testid="admin-log"
>
	{#snippet cell(line, column)}{columns.find((c) => c.id === column.id)?.value?.(line)}{/snippet}
</DataTable>
