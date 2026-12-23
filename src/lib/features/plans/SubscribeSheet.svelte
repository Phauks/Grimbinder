<script lang="ts">
	import type { PlanOffer } from '#lib/core/payments/payment-provider.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { money, payments, priceOf } from './payments-client.ts';
	import { everyPlan, planName } from './plan-names.ts';
	import Receipt from './Receipt.svelte';

	/** What is on sale; at least one. */
	let { open = $bindable(false), offers }: { open?: boolean; offers: readonly PlanOffer[] } =
		$props();

	let chosen = $state('');
	/** Off until they turn it on (Trevor, 2026-12-22: "users can choose to"). */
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
				{@const { rate, fixed, fee, total } = offer.covering}
				<Toggle
					label={t('plans.buy.cover')}
					checked={covers}
					onChange={(checked) => (covers = checked)}
				/>
				<!-- Always in place, so turning it on moves nothing. "About", since the real fee depends
				     on the card. -->
				<div class="sum" class:off={!covers} data-testid="cover-sum">
					<span
						>{t('plans.buy.share', {
							percent: intl.number(rate, { style: 'percent', maximumFractionDigits: 1 }),
							total: cents(total)
						})}</span
					><span class="money">{cents(fee - fixed)}</span>
					<span>{t('plans.buy.fixed')}</span><span class="money">{cents(fixed)}</span>
				</div>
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
	.sum {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: var(--space-1) var(--space-3);
		font-size: 0.95rem;
		color: var(--on-surface-muted);
	}
	.off {
		opacity: 0.6;
	}
	.money {
		font-variant-numeric: tabular-nums;
		text-align: end;
	}
</style>
