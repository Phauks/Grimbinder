<script lang="ts">
	import { account } from '#lib/features/account/account.svelte.ts';
	import { openAccount } from '#lib/features/shell/shell.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { adminStatus } from './admin-status.svelte.ts';
	import CopiesPanel from './CopiesPanel.svelte';
	import CountsPanel from './CountsPanel.svelte';
	import UsagePanel from './UsagePanel.svelte';

	// Server, at /server (the Dec 22 app review, points 6 and 8), for admins: the anonymous
	// counts of errors by version, and the nightly copies with a way to put back what is gone; the
	// call data used and a warning when a copy fails came with the Dec 22 admin review, and the
	// charts that look back with Trevor's ask for "historic data" (2026-12-23).
	// The Worker decides who may (worker/counts.ts, worker/admin-copies.ts).
	type Tab = 'usage' | 'copies' | 'activity';
	let tab = $state<Tab>('usage');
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
	{#if account.status === 'checking'}
		<p aria-busy="true">{t('reports.checking')}</p>
	{:else if !account.admin}
		<div class="none">
			<p>{t('server.adminsOnly')}</p>
			<Button onclick={openAccount}>{t('account.signIn.title')}</Button>
		</div>
	{:else}
		<Tabs
			bind:value={tab}
			label={t('server.title')}
			tabs={[
				{ value: 'usage', label: t('server.usage') },
				{
					value: 'copies',
					label: t('server.copies'),
					count: adminStatus.serverCount,
					warn: true
				},
				{ value: 'activity', label: t('server.activity') }
			]}
		>
			{#snippet panel(shown: Tab)}
				<div class="panel">
					{#key round}
						{#if shown === 'usage'}<UsagePanel />
						{:else if shown === 'copies'}<CopiesPanel />
						{:else}<CountsPanel />{/if}
					{/key}
				</div>
			{/snippet}
		</Tabs>
	{/if}
</Page>

<style>
	.none,
	.panel {
		display: grid;
		gap: var(--space-3);
	}
	.none {
		justify-items: start;
	}
	.panel {
		padding-top: var(--space-3);
	}
</style>
