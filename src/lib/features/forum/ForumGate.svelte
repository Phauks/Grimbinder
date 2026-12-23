<script lang="ts">
	import type { Snippet } from 'svelte';
	import { FORUM_OPEN } from '#lib/core/forum/forum.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import SignInPanel from '#lib/features/account/SignInPanel.svelte';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';

	/** The forum's screens for whoever may read them; anyone else learns why not. */
	let { children }: { children: Snippet } = $props();
</script>

<ErrorBoundary area="friends">
	{#if !FORUM_OPEN && !account.admin}
		<p>{t('forum.notOpen')}</p>
	{:else if account.status === 'signed-in'}
		{@render children()}
	{:else}
		<PageSection title={t('forum.signIn')} card>
			<p>{t('forum.signedOut')}</p>
			<SignInPanel />
		</PageSection>
	{/if}
</ErrorBoundary>

<style>
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
