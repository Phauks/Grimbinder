<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { shownEmail } from '#lib/ui/streamer-mode.ts';
	import { account } from './account.svelte.ts';
	import { ensureSignedIn } from './sign-in-page.ts';

	/**
	 * Who this device is signed in as, under the Profile's seat (Trevor, 2026-12-18: Profile and
	 * Account on one page, the account one tap away since it changes far less often). Account
	 * opens the account's settings; signed out, it goes to the sign-in page.
	 */
	let { onOpen }: { onOpen: () => void } = $props();
	const user = $derived(account.status === 'signed-in' ? account.user : undefined);
</script>

<div class="account-card" data-testid="profile-account">
	<span class="who">
		{#if user}
			<span class="handle">{user.username ?? shownEmail(user.email)}</span>
			<span class="detail">{user.username ? shownEmail(user.email) : ''}</span>
		{:else}
			<span class="detail">{t('account.card.signedOut')}</span>
		{/if}
	</span>
	{#if user}
		<Button variant="quiet" icon="account" onclick={onOpen}>{t('account.title')}</Button>
	{:else}
		<Button
			variant="accent"
			icon="account"
			onclick={() => void ensureSignedIn(t('account.switch.signInReason'))}
			>{t('account.signIn.orUp')}</Button
		>
	{/if}
</div>

<style>
	.account-card {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-2) var(--space-3);
		border: var(--card-border);
		border-radius: var(--card-radius);
		background: var(--card-background);
	}
	/* Too narrow for both, the button goes under who this is rather than breaking its words. */
	.who {
		flex: 1 1 8rem;
		display: grid;
		min-inline-size: 0;
	}
	.handle {
		color: var(--heading);
		font-size: 1.1rem;
		overflow-wrap: anywhere;
	}
	.detail {
		color: var(--on-surface-muted);
		font-family: var(--font-account);
		overflow-wrap: anywhere;
	}
	.account-card :global(.button) {
		flex-shrink: 0;
		white-space: nowrap;
	}
</style>
