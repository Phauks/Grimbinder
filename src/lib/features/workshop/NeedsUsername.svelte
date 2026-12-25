<script lang="ts">
	import { resolve } from '$app/paths';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';

	/**
	 * Says what is missing before something can be published under a username (an item, a
	 * review, an issue), with the way to it; nothing once the account has one.
	 */
	interface Props {
		signedOut: string;
		unnamed: string;
	}
	let { signedOut, unnamed }: Props = $props();
	const signedIn = $derived(account.status === 'signed-in');
</script>

{#if !signedIn}
	<p>
		{signedOut}
		<Button variant="quiet" icon="account" onclick={() => void ensureSignedIn(signedOut)}
			>{t('account.signIn.title')}</Button
		>
	</p>
{:else if !account.user?.username}
	<p>
		{unnamed}
		<a href={resolve('/account')}>{t('workshop.publish.toAccount')}</a>
	</p>
{/if}

<style>
	p {
		margin: 0;
	}
</style>
