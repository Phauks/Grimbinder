<script lang="ts">
	import AccountSettings from '#lib/features/account/AccountSettings.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
</script>

<!-- The account's settings on a page of their own for links from other screens
     (Friends, Publish); the Profile opens the same settings over itself (Trevor, 2026-12-18, A). -->
<Page>
	<AccountSettings />
</Page>
