<script lang="ts">
	import { APP_NAME } from '#lib/core/brand.ts';
	import CodeEditor from '#lib/features/codes/CodeEditor.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<svelte:head>
	<title>{`${t('codes.new')} · ${APP_NAME}`}</title>
</svelte:head>

<CodeEditor />
