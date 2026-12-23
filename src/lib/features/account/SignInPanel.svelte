<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { account } from './account.svelte.ts';
	import SignInForm from './SignInForm.svelte';

	/**
	 * The sign-in form as every signed-out page shows it, the same card everywhere (Trevor,
	 * 2026-12-23: "Make sure signing page is standard"): Account, Friends, Groups, Messages, My
	 * items, API keys, Reports, the forum and the admins' pages. `reason` says what the page needs an account for; `bare` is
	 * for a sheet, which has its own frame (`SignInSheet`). Waits while the session is checked,
	 * and says when the app is offline.
	 */
	interface Props {
		notice?: string;
		bare?: boolean;
		reason?: string;
	}
	let { notice = '', bare = false, reason }: Props = $props();
</script>

<div class="panel">
	{#if account.status === 'signed-in'}
		<!-- An admin's page, open in an account that isn't one. -->
		<p class="muted">{reason}</p>
	{:else if account.status === 'checking'}
		<p class="muted">{t('account.signIn.checking')}</p>
	{:else}
		{#if account.status === 'offline'}
			<p class="muted">{t('account.signIn.offline')}</p>
		{/if}
		<SignInForm {notice} {bare} {reason} />
	{/if}
</div>

<style>
	/* The card's width, whatever the card does with its other lines. */
	.panel {
		display: grid;
		gap: var(--space-2);
		justify-self: stretch;
	}
	.muted {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
