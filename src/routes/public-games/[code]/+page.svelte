<script lang="ts">
	import { APP_NAME } from '#lib/core/app-name.ts';
	import PublicGamePage from '#lib/features/public-games/PublicGamePage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
</script>

<svelte:head>
	<title>{`${t('public-games.title')} · ${APP_NAME}`}</title>
</svelte:head>

{#key params.code}
	<PublicGamePage code={params.code} />
{/key}
