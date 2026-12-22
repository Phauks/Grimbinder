<script lang="ts">
	import { onMount } from 'svelte';
	import { account } from '#lib/features/account/account.svelte.ts';
	import SignInPanel from '#lib/features/account/SignInPanel.svelte';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { friends } from '#lib/features/friends/friends.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Messages from './Messages.svelte';
	import { messages } from './messages.svelte.ts';

	/**
	 * Messages (Trevor, 2026-12-22: "messaging functionality between accounts outside of games",
	 * "multi user conversations"; he picked a page of its own): chats with friends, one or
	 * several at a time, and each group's own chat.
	 */
	let composing = $state(false);
	const signedIn = $derived(account.status === 'signed-in');

	onMount(() => {
		void messages.load();
		void friends.load();
	});
</script>

<Page title={t('messages.title')} fill={signedIn}>
	{#snippet actions()}
		<IconButton
			icon="add"
			label={t('messages.new')}
			disabled={!signedIn}
			onclick={() => (composing = true)}
		/>
	{/snippet}
	<ErrorBoundary area="friends">
		{#if signedIn}
			<Messages bind:composing />
		{:else}
			<PageSection title={t('messages.signIn')} card>
				<p class="line">{t('messages.signedOut')}</p>
				<SignInPanel />
			</PageSection>
		{/if}
	</ErrorBoundary>
</Page>

<style>
	.line {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
