<script lang="ts">
	import type { Asked } from '#lib/features/admin/ActSheet.svelte';
	import type { AdminAction } from '#lib/features/admin/act-protocol.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import { isClosedStatus, type Report } from './reports-protocol.ts';

	/** What an admin can do about a report of harm: each asks for its reason before it is done. */
	let { report, onAsk }: { report: Report; onAsk: (asked: Asked) => void } = $props();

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
	type Row = { action: Exclude<AdminAction, 'lift'>; icon: IconSlot; name?: string; off?: boolean };
	const rows = $derived.by((): Row[] => [
		...(report.message ? [{ ...takesDown, off: !withMessage }] : []),
		...(about?.kind === 'game'
			? ([
					{ action: 'end-listing', icon: 'hide', name: about.name, off: !about.name },
					{ action: 'close-room', icon: 'callRemove', name: about.name }
				] as const)
			: []),
		...(about?.kind === 'group'
			? ([
					{ action: 'rename-group', icon: 'edit', name: about.name },
					{ action: 'delete-group', icon: 'remove', name: about.name }
				] as const)
			: []),
		...(account
			? ([
					{ action: 'suspend', icon: 'block', name: who },
					{ action: 'clear-profile', icon: 'profile', name: who }
				] as const)
			: []),
		{ action: 'nothing', icon: 'check', off: isClosedStatus(report.status) }
	]);

	function ask({ action, name = '' }: Row) {
		const room = action === 'end-listing' || action === 'close-room';
		const group = action === 'rename-group' || action === 'delete-group';
		onAsk({
			action,
			name,
			report: report.id,
			...(room ? { room: about?.id } : group ? { group: about?.id } : { account: account?.id }),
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
			line={t(`act.line.${row.action}`)}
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
