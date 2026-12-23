<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { chatInHash } from '#lib/core/sync/message-push.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import SignInPanel from '#lib/features/account/SignInPanel.svelte';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { friends } from '#lib/features/friends/friends.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Panel from '#lib/ui/layout/Panel.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Messages from './Messages.svelte';
	import { chatOf } from './chat-changes.ts';
	import { messages } from './messages.svelte.ts';

	/**
	 * Messages (Trevor, 2026-12-22: "messaging functionality between accounts outside of games",
	 * "multi user conversations"; he picked a page of its own): chats with friends, one or
	 * several at a time, and each group's own chat.
	 */
	let composing = $state(false);
	const signedIn = $derived(account.status === 'signed-in');

	/** The chat a notification opened the page at, until it is in the list. */
	let wanted = $state<string>();
	function fromHash(): void {
		wanted = chatInHash(location.hash);
		void messages.load();
	}
	$effect(() => {
		const chat = wanted;
		if (!chat || !messages.chats || !chatOf(messages.chats, chat)) return;
		untrack(() => {
			messages.show(chat);
			wanted = undefined;
			// So that a tap on the next notification from the same chat opens it again.
			history.replaceState(history.state, '', location.pathname);
		});
	});

	onMount(() => {
		fromHash();
		void friends.load();
	});
</script>

<svelte:window onhashchange={fromHash} />

<Page title={t('messages.title')} fill={signedIn} full={signedIn}>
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
			<Panel first>
				<PageSection title={t('messages.signIn')} card>
					<p class="line">{t('messages.signedOut')}</p>
					<SignInPanel bare />
				</PageSection>
			</Panel>
		{/if}
	</ErrorBoundary>
</Page>

<style>
	.line {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
