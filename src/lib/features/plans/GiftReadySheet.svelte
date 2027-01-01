<script lang="ts">
	import { tick } from 'svelte';
	import { giftLink } from '#lib/core/payments/open-gifts.ts';
	import type { GiftsStatus } from '#lib/core/payments/payments-api.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import CardPage, { printCards } from '#lib/features/codes/CardPage.svelte';
	import GiftCard from '#lib/features/codes/GiftCard.svelte';
	import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { copyText } from '#lib/ui/clipboard.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PrintRoot from '#lib/ui/print/PrintRoot.svelte';
	import { giftLength } from './plan-names.ts';

	/** A gift of Pro behind a link, to send or print (plan M230): its card, as it prints. */
	interface Props {
		open?: boolean;
		gift: GiftsStatus['given'][number];
	}
	let { open = $bindable(false), gift }: Props = $props();

	let printing = $state(false);
	const link = $derived(giftLink(location.origin, gift.open?.secret ?? ''));
	const paper = $derived(playerSettings.current.print.pageSize);
	const from = $derived(account.user?.username || t('plans.gifts.unnamed'));

	async function print(): Promise<void> {
		printing = true;
		await tick();
		await document.fonts.ready;
		await printCards(t('plans.ready.title'), paper);
		printing = false;
	}
</script>

{#snippet card()}
	<GiftCard
		card={{
			heading: t('plans.gift.what', { length: giftLength(gift.months) }),
			line: t('plans.ready.from', { name: from }),
			look: 'gold',
			size: 'card',
			logo: true,
			qr: true
		}}
		{link}
		label={t('plans.ready.qr')}
		small={[t('plans.ready.scan'), location.host]}
	/>
{/snippet}

<BottomSheet bind:open title={t('plans.ready.title')}>
	<div class="ready" data-testid="gift-ready">
		{@render card()}
		<div class="actions">
			<Button
				variant="accent"
				icon="copy"
				onclick={() => void copyText(link, { failed: [t('plans.gifts.copyFailed')] })}
				>{t('plans.gifts.copy')}</Button
			>
			<Button icon="print" onclick={print} disabled={printing}>{t('plans.gifts.print')}</Button>
		</div>
		<p>{t('plans.ready.once')}</p>
	</div>
</BottomSheet>

{#if printing}
	<PrintRoot>
		<CardPage {paper} size="card" printed count={1}>{@render card()}</CardPage>
	</PrintRoot>
{/if}

<style>
	.ready {
		display: grid;
		gap: var(--space-4);
		padding-block-end: var(--space-2);
	}
	.actions {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-3);
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
