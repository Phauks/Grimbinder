<script lang="ts">
	import type { Asked } from '#lib/features/admin/ActSheet.svelte';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import {
		isClosedStatus,
		type Report,
		type ReportSubject
	} from '#lib/core/protocol/reports/reports-protocol.ts';

	/**
	 * What an admin or a moderator can do about a report of harm: each asks for its reason before
	 * it is done. A moderator closes and deletes no room, group or account, and can hand it on.
	 */
	let {
		report,
		onAsk,
		moderator = false
	}: { report: Report; onAsk: (asked: Asked) => void; moderator?: boolean } = $props();

	const about = $derived(report.about);
	const account = $derived(about?.account);
	const who = $derived(account?.username ?? t('reports.noUsername'));
	const takesDown = $derived.by(() => {
		const kind = report.message?.about;
		if (kind === 'recording') return { action: 'delete-recording', icon: 'remove' } as const;
		if (kind === 'stream') return { action: 'end-stream', icon: 'callRemove' } as const;
		return { action: 'delete-message', icon: 'remove' } as const;
	});
	const withMessage = $derived(!!report.message && !report.message.deleted);

	/** `off`: said, but it can't be done (any more). */
	type Row = {
		action: Exclude<Asked['action'], 'lift' | 'take-pro' | 'keep-account'>;
		icon: IconSlot;
		name?: string;
		off?: boolean;
	};
	const groupRows = ({ name, closed }: ReportSubject): Row[] => [
		{ action: 'rename-group', icon: 'edit', name, off: !!closed },
		...(moderator ? [] : [closeRow({ name, closed })])
	];
	const closeRow = ({ name, closed }: Pick<ReportSubject, 'name' | 'closed'>): Row =>
		closed
			? { action: 'keep-group', icon: 'undo', name }
			: { action: 'delete-group', icon: 'remove', name };
	const rows = $derived.by((): Row[] => [
		...(report.message ? [{ ...takesDown, off: !withMessage || account?.closed }] : []),
		...(about?.kind === 'game'
			? ([
					{ action: 'end-listing', icon: 'hide', name: about.name, off: !about.name },
					...(moderator
						? []
						: [{ action: 'close-room', icon: 'callRemove', name: about.name } as const])
				] as const)
			: []),
		...(about?.kind === 'group' ? groupRows(about) : []),
		...(about?.kind === 'item'
			? [{ action: 'hide-item', icon: 'hide', name: about.name } as const]
			: []),
		...(account
			? ([
					{ action: 'suspend', icon: 'block', name: who, off: account.closed },
					{ action: 'clear-profile', icon: 'profile', name: who, off: account.closed }
				] as const)
			: []),
		{ action: 'nothing', icon: 'check', off: isClosedStatus(report.status) },
		...(moderator
			? [
					{
						action: 'send-to-admin',
						icon: 'protected',
						off: isClosedStatus(report.status)
					} as const
				]
			: [])
	]);

	function ask({ action, name = '' }: Row) {
		const room = action === 'end-listing' || action === 'close-room';
		const group = about?.kind === 'group' && action.endsWith('-group');
		onAsk({
			action,
			name,
			report: report.id,
			...(room
				? { room: about?.id }
				: group
					? { group: about?.id }
					: action === 'hide-item'
						? { item: about?.id }
						: { account: account?.id }),
			...(action === 'suspend' && withMessage && takesDown.action === 'delete-message'
				? { withMessage }
				: {})
		});
	}
</script>

<ul data-testid="report-actions">
	{#each rows as row (row.action)}
		<ItemRow
			icon={row.icon}
			name={t(`act.row.${row.action}`, { name: row.name || t('reports.noUsername') })}
			line={row.action === 'keep-group'
				? t('act.erased', { date: intl.date(about?.closed ?? 0) })
				: t(`act.line.${row.action}`)}
			onclick={row.off ? undefined : () => ask(row)}
		>
			{#snippet state()}{#if !row.off}<Icon name="forward" />{/if}{/snippet}
		</ItemRow>
	{/each}
</ul>

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
