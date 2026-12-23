<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { account } from './account.svelte.ts';
	import { adminAccess } from './admin-access.svelte.ts';
	import AdminsOnly from './AdminsOnly.svelte';
	import LoadFailed from './LoadFailed.svelte';

	/**
	 * What every admin page puts its contents in: the page itself for an admin, who may sign in
	 * instead, or why it didn't load. A check that failed never reads as a refusal.
	 */
	interface Props {
		/** Who the page is for. */
		text: string;
		/** The page's own list didn't come, and it has none to show. */
		failed?: boolean;
		onRetry?: () => void;
		children: Snippet;
	}
	let { text, failed = false, onRetry, children }: Props = $props();
	const access = $derived(adminAccess.current);
</script>

{#if access === 'refused'}
	<AdminsOnly {text} />
{:else if access === 'failed' || failed}
	<LoadFailed onRetry={() => (access === 'failed' ? void account.refresh() : onRetry?.())} />
{:else if access === 'checking'}
	<p aria-busy="true">{t('reports.checking')}</p>
{:else}
	{@render children()}
{/if}

<style>
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
