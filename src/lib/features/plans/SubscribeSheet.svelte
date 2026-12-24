<script lang="ts">
	import type { PlanOffer } from '#lib/core/payments/payment-provider.ts';
	import { peopleOn } from '#lib/core/payments/shared-plan.ts';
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
	let { open = $bindable(false), offers: all }: { open?: boolean; offers: readonly PlanOffer[] } =
		$props();

	const forFour = $derived(all.filter(({ plan }) => peopleOn(plan) > 1));
	const forOne = $derived(all.filter(({ plan }) => peopleOn(plan) === 1));
	let shares = $state(false);
	/** Only one kind may be on sale. */
	const offers = $derived((shares || !forOne.length) && forFour.length ? forFour : forOne);

	let every = $state<PlanOffer['every']>('month');
	let covers = $state(false);
	let busy = $state(false);
	const offer = $derived(offers.find((each) => each.every === every) ?? offers[0]);
	const people = $derived(peopleOn(offer.plan));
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
	<div class="buy" data-testid="buy">
		{#if forOne.length && forFour.length}
			<!-- eslint-disable-next-line grim/dropdown-choice -- as in the mockup Trevor picked the shared plan from (2026-12-24) -->
			<ChoiceGroup
				label={t('plans.buy.who')}
				hideLabel
				layout="joined"
				value={shares ? 'four' : 'me'}
				options={[
					{ value: 'me', label: t('plans.buy.me') },
					{ value: 'four', label: t('plans.buy.people', { count: peopleOn(forFour[0].plan) }) }
				]}
				onChange={(who) => (shares = who === 'four')}
			/>
			<p>
				{people > 1
					? t(offer.every === 'year' ? 'plans.buy.eachYear' : 'plans.buy.eachMonth', {
							count: people - 1,
							price: cents(offer.amount / people)
						})
					: t('plans.buy.forMe')}
			</p>
		{/if}
		{#if offers.length > 1}
			<ChoiceGroup
				label={t('plans.buy.plan')}
				hideLabel
				layout="joined"
				value={offer.every}
				options={offers.map(({ every }) => ({
					value: every,
					label: every === 'year' ? t('plans.buy.yearly') : t('plans.buy.monthly')
				}))}
				onChange={(value) => (every = value)}
			/>
		{/if}
		{#snippet cover()}
			{#if offer.covering}
				<CoverFees covering={offer.covering} currency={offer.currency} bind:covers />
			{/if}
		{/snippet}
		<Receipt
			lines={[{ label: planName(offer), amount: cents(offer.amount) }]}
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
	/* As tall for either, so nothing under it moves. */
	p {
		min-block-size: calc(3 * 1.3em * var(--line-spacing));
		margin: 0;
		line-height: calc(1.3 * var(--line-spacing));
		color: var(--on-surface-muted);
	}
</style>
