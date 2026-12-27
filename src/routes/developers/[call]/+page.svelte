<script lang="ts">
	import { apiCall } from '#lib/core/api-guide/index.ts';
	import { APP_NAME } from '#lib/core/brand.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import ApiPage from '#lib/features/developers/ApiPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
	const name = $derived(apiCall(params.call, account.admin)?.name ?? t('developers.title'));
</script>

<svelte:head>
	<title>{name} · {APP_NAME}</title>
</svelte:head>

<!-- A call the app doesn't know (an old or mistyped link) shows them all. -->
<ApiPage chosen={params.call} />
