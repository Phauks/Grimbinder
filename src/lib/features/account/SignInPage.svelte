<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import { PAGE_NAMES } from '#lib/features/shell/page-names.ts';
	import { APP_NAME } from '#lib/core/brand.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { account } from './account.svelte.ts';
	import SignInForm from './SignInForm.svelte';
	import {
		signInBack,
		signInDone,
		signInFrom,
		signInLeft,
		type SignInAsk
	} from './sign-in-page.ts';

	/**
	 * The one sign-in page (sign-in-page.ts), the same wherever it was asked for. `ask` is set
	 * while the page that asked is still loaded under it; without it, the address says where to
	 * go back to.
	 */
	let { ask }: { ask?: SignInAsk } = $props();
	const from = $derived(ask?.from ?? signInFrom(location.hash, location.origin));
	const done = $derived(
		account.status === 'signed-in' && (!ask?.adding || account.user?.id !== ask.adding)
	);

	let left = false;
	$effect(() => {
		if (!done || left) return;
		left = true;
		signInDone(ask, from);
	});

	let top = $state<HTMLElement>();
	onMount(() => {
		window.scrollTo(0, 0);
		top?.focus({ preventScroll: true });
		return () => {
			const signedIn = done;
			void tick().then(() => signInLeft(signedIn));
		};
	});
</script>

<!-- Drawn over other pages too, where the layout names the tab for the page underneath. -->
<svelte:head>
	<title>{`${t(PAGE_NAMES['/sign-in'])} · ${APP_NAME}`}</title>
</svelte:head>

<Page at="/sign-in">
	<div class="sign-in" bind:this={top} tabindex="-1">
		<div class="back">
			<Button variant="quiet" icon="back" onclick={() => signInBack(ask)} data-way-back
				>{t('common.back')}</Button
			>
		</div>
		<!-- Always there, so finding out never moves the form. -->
		<p role="status">{account.status === 'offline' ? t('account.signIn.offline') : ''}</p>
		<SignInForm notice={ask?.notice} reason={ask?.reason} />
	</div>
</Page>

<style>
	.sign-in {
		display: grid;
		gap: var(--space-2);
		inline-size: 100%;
		max-inline-size: 26rem;
		justify-self: center;
		outline: none;
	}
	.back {
		justify-self: start;
	}
	p {
		margin: 0;
		min-block-size: 1lh;
		color: var(--on-surface-muted);
		text-align: center;
	}
</style>
