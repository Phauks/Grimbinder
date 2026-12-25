<script lang="ts">
	import type { PlanOffer } from '#lib/core/payments/payment-provider.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import CoverFees from './CoverFees.svelte';
	import { money, payments, priceOf } from './payments-client.ts';
	import { everyPlan, planName } from './plan-names.ts';
	import Receipt from './Receipt.svelte';

	/** What is on sale; at least one. */
	let { open = $bindable(false), offers }: { open?: boolean; offers: readonly PlanOffer[] } =
		$props();

	let chosen = $state('');
	let covers = $state(false);
	let busy = $state(false);
	const offer = $derived(offers.find(({ plan }) => plan === chosen) ?? offers[0]);
	const cents = (amount: number) => money(amount, offer.currency);

	async function pay(): Promise<void> {
		if (!(await ensureAdult('pro'))) return;
		busy = true;
		try {
			const { url } = await payments.checkout(offer.plan, covers && Boolean(offer.covering));
			location.assign(url);
		} catch (e) {
			toast(t('plans.buy.failed'), e instanceof Error ? e.message : String(e));
			busy = false;
		}
	}
</script>

<BottomSheet bind:open title={t('plans.buy.title')}>
	<div class="buy">
		{#if offers.length > 1}
			<ChoiceGroup
				label={t('plans.buy.plan')}
				hideLabel
				layout="joined"
				value={offer.plan}
				options={offers.map(({ plan, every }) => ({
					value: plan,
					label: every === 'year' ? t('plans.buy.yearly') : t('plans.buy.monthly')
				}))}
				onChange={(plan) => (chosen = plan)}
			/>
		{/if}
		{#snippet cover()}
			{#if offer.covering}
				<CoverFees covering={offer.covering} currency={offer.currency} bind:covers />
			{/if}
		{/snippet}
		<Receipt
			lines={[{ label: planName(offer.every), amount: cents(offer.amount) }]}
			total={{ label: everyPlan(offer.every), amount: cents(priceOf(offer, covers)) }}
			children={offer.covering ? cover : undefined}
		/>
		<Button variant="accent" onclick={pay} disabled={busy}>{t('plans.buy.pay')}</Button>
	</div>
</BottomSheet>

<style>
	.buy {
		display: grid;
		gap: var(--space-4);
		padding-block-end: var(--space-2);
	}
</style>
