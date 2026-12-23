<script lang="ts">
	import { openAccount } from '#lib/features/shell/shell.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { account } from './account.svelte.ts';
	import { secondStep } from './identity.svelte.ts';

	/**
	 * In place of an admin page for whoever can't open it: signing in, or for an admin who has yet
	 * to pass the second step on this device, that.
	 */
	interface Props {
		/** Who the page is for. */
		text: string;
		/** The second step was passed, for a page that doesn't follow `account.admin`. */
		onPassed?: () => void;
	}
	let { text, onPassed }: Props = $props();
	const waiting = $derived(account.secondStep === 'set-up' || account.secondStep === 'enter');

	async function pass(): Promise<void> {
		if (await secondStep.ask()) onPassed?.();
	}
</script>

<div class="none">
	{#if waiting}
		{@const setUp = account.secondStep === 'set-up'}
		<p>{t(setUp ? 'account.step.setUpFirst' : 'account.step.enterFirst')}</p>
		<Button onclick={() => void pass()}
			>{t(setUp ? 'account.step.setUp' : 'account.step.enter')}</Button
		>
	{:else}
		<p>{text}</p>
		<Button onclick={openAccount}>{t('account.signIn.title')}</Button>
	{/if}
</div>

<style>
	.none {
		display: grid;
		justify-items: start;
		gap: var(--space-2);
		padding: var(--space-2);
		color: var(--on-surface-muted);
	}
	p {
		margin: 0;
	}
</style>
