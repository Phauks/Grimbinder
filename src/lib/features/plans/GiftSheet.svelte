<script lang="ts">
	import type { PlanOffer } from '#lib/core/payments/payment-provider.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { friends } from '#lib/features/friends/friends.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import CoverFees from './CoverFees.svelte';
	import { money, payments, priceOf } from './payments-client.ts';
	import { giftLength, giftName } from './plan-names.ts';
	import Receipt from './Receipt.svelte';

	/**
	 * Buying Pro for a friend (Trevor, 2026-12-24: "allow users to give memberships to other
	 * users", for "their friends in the app"): one payment that never renews.
	 */
	interface Props {
		open?: boolean;
		/** The account id of the friend it was opened from. */
		to?: string;
	}
	let { open = $bindable(false), to = '' }: Props = $props();

	/** What is on sale, read before the sheet shows so nothing in it moves. */
	let offers = $state.raw<readonly PlanOffer[]>([]);
	let picked = $state<string>();
	let chosen = $state('');
	let covers = $state(false);
	let busy = $state(false);

	$effect(() => {
		if (!open) return;
		let gone = false;
		picked = undefined;
		Promise.all([payments.gifts(), friends.load()]).then(
			([gifts]) => {
				if (gone) return;
				offers = gifts?.plans ?? [];
				if (offers.length) return;
				open = false;
				toast(t('plans.notOpen'));
			},
			(e: unknown) => {
				if (gone) return;
				open = false;
				toast(t('plans.buy.failed'), e instanceof Error ? e.message : String(e));
			}
		);
		return () => (gone = true);
	});

	const isOpen = (): boolean => open && offers.length > 0;
	const setOpen = (value: boolean) => (open = value);

	const list = $derived(friends.data?.friends ?? []);
	const who = $derived(list.find(({ id }) => id === (picked ?? to))?.id);
	const offer = $derived(offers.find(({ plan }) => plan === chosen) ?? offers[0]);

	async function pay(friend: string): Promise<void> {
		if (!(await ensureAdult('pro'))) return;
		busy = true;
		try {
			const { url } = await payments.give(friend, offer.plan, covers && Boolean(offer.covering));
			location.assign(url);
		} catch (e) {
			toast(t('plans.buy.failed'), e instanceof Error ? e.message : String(e));
			busy = false;
		}
	}
</script>

<BottomSheet bind:open={isOpen, setOpen} title={t('plans.gift.title')}>
	{#if offer}
		<div class="gift" data-testid="gift">
			<Select
				label={t('plans.gift.friend')}
				placeholder={t(list.length ? 'plans.gift.choose' : 'none.friends')}
				value={who}
				options={list.map(({ id, username }) => ({
					value: id,
					label: username ?? t('friends.noUsername')
				}))}
				onChange={(id) => (picked = id)}
				disabled={!list.length}
			/>
			{#if offers.length > 1}
				<ChoiceGroup
					label={t('plans.gift.howLong')}
					layout="joined"
					value={offer.plan}
					options={offers.map(({ plan, every }) => ({
						value: plan,
						label: giftLength(every === 'year' ? 12 : 1)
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
				lines={[{ label: giftName(offer.every), amount: money(offer.amount, offer.currency) }]}
				total={{
					label: t('plans.gift.once'),
					amount: money(priceOf(offer, covers), offer.currency)
				}}
				children={offer.covering ? cover : undefined}
			/>
			<Button variant="accent" onclick={() => who && pay(who)} disabled={busy || !who}
				>{t('plans.buy.pay')}</Button
			>
			<p>{t('plans.gift.small')}</p>
		</div>
	{/if}
</BottomSheet>

<style>
	.gift {
		display: grid;
		gap: var(--space-4);
		padding-block-end: var(--space-2);
	}
	p {
		margin: 0;
		font-size: 0.9rem;
		color: var(--on-surface-muted);
	}
</style>
