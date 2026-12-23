<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import FileGuidePage from '#lib/features/workshop/file-guide/FileGuidePage.svelte';
</script>

<svelte:head>
	<title>{t('workshop.guide.title')}</title>
</svelte:head>

<FileGuidePage />
