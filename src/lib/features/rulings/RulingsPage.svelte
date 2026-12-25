<script lang="ts">
	import { onMount } from 'svelte';
	import { account } from '#lib/features/account/account.svelte.ts';
	import SignInPanel from '#lib/features/account/SignInPanel.svelte';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import RulingInbox from './RulingInbox.svelte';
	import { rulings } from './rulings.svelte.ts';
	import WhoCanAsk from './WhoCanAsk.svelte';

	/**
	 * Rulings (plan M159, Trevor 2026-12-23): the questions Storytellers asked you about their
	 * games, and who may ask. Until you say yes to someone, saying so is the whole page.
	 */
	const signedIn = $derived(account.status === 'signed-in');
	const data = $derived(rulings.data);
	let settings = $state(false);
	/** Decided as the page opens, so saying yes to friends leaves the groups' switches there. */
	let starting = $state<boolean>();
	$effect(() => {
		if (!data) starting = undefined;
		else starting ??= !data.friends && !data.groups.some(({ on }) => on) && !data.received.length;
	});

	onMount(() => void rulings.load());
</script>

<Page title={t('rulings.title')}>
	{#snippet actions()}
		<IconButton
			icon="settings"
			label={t('rulings.who')}
			disabled={!signedIn || !data || starting}
			onclick={() => (settings = true)}
		/>
	{/snippet}
	<ErrorBoundary area="friends">
		{#if !signedIn}
			<PageSection title={t('rulings.signIn')} card>
				<p>{t('rulings.signedOut')}</p>
				<SignInPanel />
			</PageSection>
		{:else if !data}
			<p>{rulings.error || t('friends.loading')}</p>
		{:else}
			{#if starting}
				<PageSection title={t('rulings.who')} card><WhoCanAsk /></PageSection>
			{/if}
			{#if !starting || data.received.length}<RulingInbox />{/if}
		{/if}
	</ErrorBoundary>
</Page>

<Dialog bind:open={settings} title={t('rulings.who')}><WhoCanAsk /></Dialog>

<style>
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
