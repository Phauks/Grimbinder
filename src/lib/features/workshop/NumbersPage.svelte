<script lang="ts">
	import { resolve } from '$app/paths';
	import { account } from '#lib/features/account/account.svelte.ts';
	import SignInNeeded from '#lib/features/account/SignInNeeded.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Crumbs from '#lib/ui/layout/Crumbs.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import WorkshopNumbers from './WorkshopNumbers.svelte';

	/** Every item's numbers on one page, reached from My items (Trevor, 2026-12-25). */
</script>

<Page title={t('workshop.numbers.title')}>
	{#snippet subtitle()}
		<Crumbs crumbs={[{ label: t('workshop.mine.title'), href: resolve('/workshop/mine') }]}>
			<Icon name="charts" />
			{t('workshop.numbers')}
		</Crumbs>
	{/snippet}
	{#if account.status === 'signed-out'}
		<SignInNeeded reason={t('workshop.numbers.signedOut')} />
	{:else if account.status === 'signed-in'}
		<WorkshopNumbers />
	{/if}
</Page>
