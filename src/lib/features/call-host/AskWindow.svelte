<script lang="ts">
	import { BRAND } from '#lib/core/brand.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { spacedCode } from './host-state.ts';

	/**
	 * The app's small window before it runs a call for a game in a browser: any page can hold a link
	 * that asks for one, so the person at this computer says yes first.
	 */
	interface Props {
		/** The room's join code. */
		code: string;
		/** Another call runs here, which moves to our servers with a yes. */
		instead: boolean;
		onAnswer: (yes: boolean) => void;
	}
	let { code, instead, onAnswer }: Props = $props();
</script>

<svelte:head><title>{t('call-host.name', { app: BRAND.shortName })}</title></svelte:head>

<main data-testid="call-ask">
	<div class="ask" {@attach moreGlow}>
		<span class="mark"><Icon name="data" /></span>
		<h1>{t('call-host.ask')}</h1>
		<p>{t('call-host.ask.what', { code: spacedCode(code) })}</p>
		{#if instead}<p>{t('call-host.ask.instead', { app: BRAND.shortName })}</p>{/if}
	</div>
	<div class="foot">
		<Button variant="quiet" onclick={() => onAnswer(false)}>{t('common.cancel')}</Button>
		<Button variant="solid" onclick={() => onAnswer(true)} data-testid="call-run"
			>{t('call-host.ask.yes')}</Button
		>
	</div>
</main>

<style>
	main {
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		gap: var(--space-4);
		padding: var(--space-4);
		block-size: 100dvh;
		background: var(--surface);
		color: var(--on-surface);
	}
	.ask {
		display: grid;
		align-content: center;
		justify-items: center;
		gap: var(--space-3);
		overflow: auto;
		text-align: center;
		text-wrap: balance;
	}
	.mark {
		--icon-scale: 2;
		display: grid;
		place-items: center;
		inline-size: 5rem;
		block-size: 5rem;
		border-radius: 50%;
		background: var(--surface-raised);
		color: var(--accent);
	}
	h1 {
		margin: 0;
		font-size: 1.5rem;
		color: var(--heading);
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
	.foot {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-3);
	}
</style>
