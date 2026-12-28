<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import AgreeFirst from './AgreeFirst.svelte';
	import SignInNeeded from './SignInNeeded.svelte';
	import { account } from './account.svelte.ts';
	import { secondStep } from './identity.svelte.ts';

	/**
	 * In place of an admin page for whoever can't open it: signing in, or for an admin who has yet
	 * to pass the second step on this device or agree to the rules, that.
	 */
	interface Props {
		/** Who the page is for. */
		text: string;
	}
	let { text }: Props = $props();
	const waiting = $derived(account.secondStep === 'set-up' || account.secondStep === 'enter');
</script>

<!-- Asked only of a device past the second step, or of the local server, which needs none. -->
{#if account.mustAgree}
	<div class="none"><AgreeFirst /></div>
{:else if waiting}
	{@const setUp = account.secondStep === 'set-up'}
	<div class="none">
		<p>{t(setUp ? 'account.step.setUpFirst' : 'account.step.enterFirst')}</p>
		<Button onclick={() => void secondStep.ask()}
			>{t(setUp ? 'account.step.setUp' : 'account.step.enter')}</Button
		>
	</div>
{:else}
	<SignInNeeded reason={text} />
{/if}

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
