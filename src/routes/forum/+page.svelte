<script lang="ts">
	import ForumPage from '#lib/features/forum/ForumPage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{t('forum.title')}</title>
</svelte:head>

<ForumPage />
