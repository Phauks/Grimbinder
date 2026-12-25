<script lang="ts">
	import { tick } from 'svelte';
	import { page } from '$app/state';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { account } from './account.svelte.ts';
	import { signInInstead } from './sign-in-page.ts';

	/**
	 * In place of a page's contents for someone signed out: goes to the sign-in page, which comes
	 * back here (sign-in-page.ts). `reason` says what the page needs an account for. Waits while
	 * the session is checked. An admin's page open in an account that isn't one says so.
	 */
	interface Props {
		notice?: string;
		reason?: string;
	}
	let { notice, reason }: Props = $props();

	$effect(() => {
		if (account.status === 'checking' || account.status === 'signed-in') return;
		const ask = { reason, notice };
		const shown = page.state.signIn;
		// Something here asked already, or this page did.
		if (shown && (shown.place === 'over' || shown.notice === ask.notice)) return;
		let gone = false;
		// A page that has just opened finishes opening first.
		void tick().then(() => gone || signInInstead(ask));
		return () => {
			gone = true;
		};
	});
</script>

{#if account.status === 'signed-in'}
	<p>{reason}</p>
{:else}
	<p>{account.status === 'checking' ? t('account.signIn.checking') : ''}</p>
{/if}

<style>
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
