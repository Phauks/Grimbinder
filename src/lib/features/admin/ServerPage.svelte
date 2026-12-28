<script lang="ts">
	import { account } from '#lib/features/account/account.svelte.ts';
	import AdminGate from '#lib/features/account/AdminGate.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { maintenance } from '#lib/features/maintenance/maintenance.svelte.ts';
	import { adminStatus } from './admin-status.svelte.ts';
	import CopiesPanel from './CopiesPanel.svelte';
	import CountsPanel from './CountsPanel.svelte';
	import LoadPanel from './LoadPanel.svelte';
	import MaintenancePanel from './MaintenancePanel.svelte';
	import StatusPanel from './StatusPanel.svelte';
	import UsagePanel from './UsagePanel.svelte';

	// Server, at /server (the Dec 22 app review, points 6 and 8), for admins: the anonymous
	// counts of errors by version, and the nightly copies with a way to put back what is gone. The
	// call data used and a warning when a copy fails came with the Dec 22 admin review, and the charts that look back with Trevor's ask for "historic data" (2026-12-23).
	// Maintenance closes the site for a while (M190), Status page says what went wrong (M207), and
	// Load is how busy the server is (M219). The Worker decides who may (worker/counts.ts, worker/admin-copies.ts).
	type Tab = 'load' | 'usage' | 'copies' | 'activity' | 'maintenance' | 'status';
	let tab = $state<Tab>('load');
	/** Goes up on Refresh, which reads the open tab again. */
	let round = $state(0);

	async function refresh() {
		round += 1;
		try {
			await adminStatus.refresh();
		} catch {
			toast(t('server.usage.loadFailed'), t('reports.sendFailedDetail'));
		}
	}
</script>

<Page title={t('server.title')}>
	{#snippet actions()}
		<IconButton
			icon="refresh"
			label={t('errors.diag.refresh')}
			disabled={!account.admin}
			onclick={() => void refresh()}
		/>
	{/snippet}
	<AdminGate text={t('server.adminsOnly')}>
		<Tabs
			bind:value={tab}
			label={t('server.title')}
			dense
			tabs={[
				{ value: 'load', label: t('server.load') },
				{ value: 'usage', label: t('server.usage') },
				{
					value: 'copies',
					label: t('server.copies'),
					count: adminStatus.serverCount,
					warn: true
				},
				{ value: 'activity', label: t('server.activity') },
				{
					value: 'maintenance',
					label: t('maintenance.tab'),
					count: maintenance.plan ? 1 : 0,
					warn: true
				},
				{ value: 'status', label: t('server.status') }
			]}
		>
			{#snippet panel(shown: Tab)}
				<div class="panel">
					{#key round}
						{#if !account.admin}<p aria-busy="true">{t('account.loading')}</p>
						{:else if shown === 'load'}<LoadPanel />
						{:else if shown === 'usage'}<UsagePanel />
						{:else if shown === 'copies'}<CopiesPanel />
						{:else if shown === 'activity'}<CountsPanel />
						{:else if shown === 'maintenance'}<MaintenancePanel />
						{:else}<StatusPanel />{/if}
					{/key}
				</div>
			{/snippet}
		</Tabs>
	</AdminGate>
</Page>

<style>
	.panel {
		display: grid;
		gap: var(--space-3);
		padding-top: var(--space-3);
	}
</style>
