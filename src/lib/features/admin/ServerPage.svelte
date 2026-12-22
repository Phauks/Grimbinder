<script lang="ts">
	import { account } from '#lib/features/account/account.svelte.ts';
	import { openAccount } from '#lib/features/shell/shell.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import CopiesPanel from './CopiesPanel.svelte';
	import CountsPanel from './CountsPanel.svelte';

	// Server, at /server (the Dec 22 app review, points 6 and 8), for admins: the anonymous
	// counts of errors by version, and the nightly copies with a way to put back what is gone.
	// The Worker decides who may (worker/counts.ts, worker/admin-copies.ts).
	type Tab = 'errors' | 'copies';
	let tab = $state<Tab>('errors');
</script>

<Page title={t('server.title')}>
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
				{ value: 'errors', label: t('server.errors') },
				{ value: 'copies', label: t('server.copies') }
			]}
		>
			{#snippet panel(shown: Tab)}
				<div class="panel">
					{#if shown === 'errors'}<CountsPanel />{:else}<CopiesPanel />{/if}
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
