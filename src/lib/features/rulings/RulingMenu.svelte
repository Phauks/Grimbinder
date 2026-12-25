<script lang="ts">
	import { nameOf } from '#lib/features/messages/chat-view.ts';
	import type { ChatPerson } from '#lib/core/protocol/messages/messages-protocol.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { QUESTION_LINE, rulingReportId } from '#lib/core/protocol/rulings/rulings-protocol.ts';
	import { rulings } from './rulings.svelte.ts';

	/** Report and Block for whoever wrote a question (line 0) or an answer. */
	interface Props {
		id: string;
		line: number;
		by: ChatPerson;
		text: string;
	}
	let { id, line, by, text }: Props = $props();

	const name = $derived(nameOf(by));
	let blocking = $state(false);

	function report(): void {
		const kind = line === QUESTION_LINE ? 'question' : 'answer';
		reportDialog.show({
			kind: 'removal',
			title: t(`rulings.report.${kind}`, { name }),
			body: t(`rulings.report.${kind}Text`, { text }),
			message: { chat: rulingReportId(id), line: String(line) }
		});
	}
	async function block(): Promise<void> {
		try {
			await rulings.block(id, line);
		} catch (e) {
			toast(t('rulings.failed'), e instanceof Error ? e.message : String(e));
		}
	}
</script>

<Menu
	label={t('rulings.actions', { name })}
	items={[
		{ value: 'report', label: t('rulings.report'), icon: 'report', onSelect: report },
		{
			value: 'block',
			label: t('rulings.block'),
			icon: 'block',
			onSelect: () => (blocking = true)
		}
	]}
/>
<ConfirmDialog
	bind:open={blocking}
	danger
	title={t('friends.confirmBlock.title', { name })}
	description={t('rulings.block.text')}
	onConfirm={() => void block()}
/>
