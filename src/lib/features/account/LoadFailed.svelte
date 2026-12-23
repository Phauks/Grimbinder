<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';

	/** In place of a page whose list didn't come: that it didn't, and another try. */
	let { onRetry }: { onRetry: () => void } = $props();
</script>

<div role="alert">
	<p>{t('account.loadFailed')}</p>
	<Button icon="refresh" onclick={onRetry}>{t('account.scripts.retry')}</Button>
</div>

<style>
	div {
		display: grid;
		justify-items: start;
		gap: var(--space-3);
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
