<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { account } from '#lib/features/account/account.svelte.ts';
	import SignInNeeded from '#lib/features/account/SignInNeeded.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import GivenItems from './GivenItems.svelte';
	import Invitations from './Invitations.svelte';
	import WorkshopTable from './WorkshopTable.svelte';
	import { loadMine, myItems } from './workshop-publish.svelte.ts';

	/**
	 * My items (Trevor, 2026-12-18, menu option A): what this account published or works on,
	 * hidden or unlisted ones too, in Search's own table; a row opens the item's page. Invitations
	 * to work on others' come first, and what others shared to download or test last.
	 */
	$effect(() => {
		if (account.status === 'signed-in') void loadMine();
	});
</script>

<Page title={t('workshop.mine.title')}>
	{#snippet actions()}
		<IconButton
			icon="charts"
			label={t('workshop.numbers.title')}
			disabled={account.status !== 'signed-in'}
			onclick={() => void goto(resolve('/workshop/mine/numbers'))}
		/>
		<IconButton
			icon="refresh"
			label={t('workshop.updates.check')}
			disabled={account.status !== 'signed-in' || myItems.status === 'loading'}
			onclick={() => void loadMine()}
		/>
	{/snippet}
	{#if account.status === 'signed-out'}
		<SignInNeeded reason={t('workshop.mine.signedOut')} />
	{:else}
		{#if myItems.invitations.length}<Invitations invitations={myItems.invitations} />{/if}
		<WorkshopTable filter={{ term: '', tags: [] }} source={myItems} />
		{#if myItems.given.length}<GivenItems items={myItems.given} />{/if}
	{/if}
</Page>
