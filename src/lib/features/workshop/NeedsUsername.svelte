<script lang="ts">
	import { resolve } from '$app/paths';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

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

{#if !signedIn || !account.user?.username}
	<p>
		{signedIn ? unnamed : signedOut}
		<a href={resolve('/account')}>{t('workshop.publish.toAccount')}</a>
	</p>
{/if}

<style>
	p {
		margin: 0;
	}
</style>
