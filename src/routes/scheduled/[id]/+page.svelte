<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import ScheduledGamePage from '#lib/features/schedule/ScheduledGamePage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
</script>

<svelte:head>
	<title>{`${t('schedule.comingUp')} · ${APP_NAME}`}</title>
</svelte:head>

{#key params.id}
	<ScheduledGamePage id={params.id} />
{/key}
