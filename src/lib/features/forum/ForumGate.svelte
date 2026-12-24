<script lang="ts">
	import type { Snippet } from 'svelte';
	import { FORUM_OPEN } from '#lib/core/forum/forum.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import SignInNeeded from '#lib/features/account/SignInNeeded.svelte';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/** The forum's screens for whoever may read them; anyone else learns why not. */
	let { children }: { children: Snippet } = $props();
</script>

<ErrorBoundary area="friends">
	{#if !FORUM_OPEN && !account.admin}
		<p>{t('forum.notOpen')}</p>
	{:else if account.status === 'signed-in'}
		{@render children()}
	{:else}
		<SignInNeeded reason={t('forum.signedOut')} />
	{/if}
</ErrorBoundary>

<style>
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
