<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import RecordingPlayer from '#lib/features/voice/recording/RecordingPlayer.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
</script>

<svelte:head>
	<title>{`${t('voice.recordings.title')} · ${APP_NAME}`}</title>
</svelte:head>

{#key params.id}
	<RecordingPlayer id={params.id} />
{/key}
