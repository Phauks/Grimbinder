<script lang="ts">
	import type { Snippet } from 'svelte';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import SignInNeeded from '#lib/features/account/SignInNeeded.svelte';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { forumAccess, forumAge } from './forum-access.svelte.ts';

	/** The forum's screens for whoever may read them; anyone else learns why not. */
	interface Props {
		children: Snippet;
		/** For a request only its writer and the admins read, which takes an account and no age. */
		kept?: boolean;
	}
	let { children, kept = false }: Props = $props();
	const bar = $derived(kept && account.status === 'signed-in' ? undefined : forumAccess.bar);
</script>

<ErrorBoundary area="friends">
	{#if bar === 'closed'}
		<p>{t('forum.notOpen')}</p>
	{:else if bar === 'signed-out'}
		<SignInNeeded reason={t('forum.signedOut')} />
	{:else if bar === 'age'}
		<div class="age">
			<p>{t('forum.adults', { age: forumAge })}</p>
			<Button variant="accent" onclick={() => void ensureAdult('forum')}
				>{t('forum.sayAdult', { age: forumAge })}</Button
			>
		</div>
	{:else}
		{@render children()}
	{/if}
</ErrorBoundary>

<style>
	.age {
		display: grid;
		justify-items: start;
		gap: var(--space-3);
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
