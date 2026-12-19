<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import AccountSettings from '#lib/features/account/AccountSettings.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
</script>

<svelte:head>
	<title>{t('account.pageTitle')}</title>
</svelte:head>

<!-- The account's settings, or signing in, on a page of their own for links from other screens
     (Friends, Publish); the Profile opens the same settings over itself (Trevor, 2026-12-18, A). -->
<Page title={t('account.title')}>
	<AccountSettings />
</Page>
