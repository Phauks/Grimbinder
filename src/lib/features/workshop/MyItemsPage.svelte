<script lang="ts">
	import { resolve } from '$app/paths';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import GivenItems from './GivenItems.svelte';
	import Invitations from './Invitations.svelte';
	import BoughtItems from './sales/BoughtItems.svelte';
	import GettingPaid from './sales/GettingPaid.svelte';
	import WorkshopTable from './WorkshopTable.svelte';
	import { loadMine, myItems } from './workshop-publish.svelte.ts';

	/**
	 * My items (Trevor, 2026-12-18, menu option A): what this account published or works on,
	 * hidden or unlisted ones too, in Search's own table; a row opens the item's page. Invitations
	 * to work on others' come first, then what it bought, being paid (while sales are on), and
	 * what others shared to download or test last.
	 */
	$effect(() => {
		if (account.status === 'signed-in') void loadMine();
	});
</script>

<Page title={t('workshop.mine.title')}>
	{#snippet actions()}
		<IconButton
			icon="refresh"
			label={t('workshop.updates.check')}
			disabled={account.status !== 'signed-in' || myItems.status === 'loading'}
			onclick={() => void loadMine()}
		/>
	{/snippet}
	{#if account.status === 'signed-out'}
		<SettingRow label={t('workshop.mine.title')} description={t('workshop.mine.signedOut')}>
			{#snippet control()}<Button variant="quiet" href={resolve('/account')}
					>{t('api-keys.signIn')}</Button
				>{/snippet}
		</SettingRow>
	{:else}
		{#if myItems.invitations.length}<Invitations invitations={myItems.invitations} />{/if}
		<WorkshopTable filter={{ term: '', tags: [] }} source={myItems} />
		{#if myItems.bought.length}<BoughtItems bought={myItems.bought} />{/if}
		{#if myItems.selling}<GettingPaid selling={myItems.selling} />{/if}
		{#if myItems.given.length}<GivenItems items={myItems.given} />{/if}
	{/if}
</Page>
