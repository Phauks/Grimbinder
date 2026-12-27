<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { news } from './news.svelte.ts';

	/** In the posts' place while they load, or when they can't. */
</script>

<div>
	<p>{news.failed ? t('news.failed') : t('news.loading')}</p>
	{#if news.failed}
		<Button icon="refresh" onclick={() => void news.load()}>{t('errors.tryAgain')}</Button>
	{/if}
</div>

<style>
	div {
		display: grid;
		justify-items: start;
		gap: var(--space-3);
		padding: var(--space-4) var(--page-gutter);
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
