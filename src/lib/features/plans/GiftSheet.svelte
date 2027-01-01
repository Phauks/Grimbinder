<script lang="ts">
	import { GIFT_FOR_MAX, GIFT_MESSAGE_MAX, type GiftWay } from '#lib/core/payments/open-gifts.ts';
	import type { PlanOffer } from '#lib/core/payments/payment-provider.ts';
	import { normaliseEmail } from '#lib/core/protocol/account/account-protocol.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { friends } from '#lib/features/friends/friends.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import CoverFees from './CoverFees.svelte';
	import { money, payments, priceOf } from './payments-client.ts';
	import { giftLength, giftName } from './plan-names.ts';
	import Receipt from './Receipt.svelte';

	/**
	 * Buying Pro for someone else, in one payment that never renews: a friend in the app (Trevor,
	 * 2026-12-24), someone by email, or whoever gets a link, which can be printed too (plan M230;
	 * Trevor, 2026-12-31, picked "choose who, then pay").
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
	let way = $state<GiftWay>('friend');
	let email = $state('');
	let label = $state('');
	let message = $state('');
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
				way = to || list.length ? 'friend' : 'email';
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

	const ready = $derived(
		way === 'link' || (way === 'friend' ? who !== undefined : normaliseEmail(email) !== undefined)
	);

	async function pay(): Promise<void> {
		if (!(await ensureAdult('pro'))) return;
		busy = true;
		try {
			const { url } = await payments.give({
				way,
				...(way === 'friend' && { to: who }),
				...(way === 'email' && { to: email }),
				...(way === 'link' && { for: label }),
				message,
				plan: offer.plan,
				coversFees: covers && Boolean(offer.covering)
			});
			location.assign(url);
		} catch (e) {
			toast(t('plans.buy.failed'), e instanceof Error ? e.message : String(e));
			busy = false;
		}
	}
</script>

<BottomSheet bind:open={isOpen, setOpen} title={t('plans.gift.title')} wide>
	{#if offer}
		<div class="gift" data-testid="gift">
			<div class="column">
				<!-- eslint-disable-next-line grim/dropdown-choice -- as in the mockup Trevor picked (2026-12-31): the ways to give show at once -->
				<ChoiceGroup
					label={t('plans.gift.how')}
					layout="joined"
					value={way}
					options={[
						{ value: 'friend', label: t('plans.gift.way.friend') },
						{ value: 'email', label: t('plans.gift.way.email') },
						{ value: 'link', label: t('plans.gift.way.link') }
					]}
					onChange={(value) => (way = value)}
				/>
				{#if way === 'friend'}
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
				{:else if way === 'email'}
					<TextField label={t('plans.gift.email')} type="email" bind:value={email} />
				{:else}
					<TextField label={t('plans.gift.for')} maxlength={GIFT_FOR_MAX} bind:value={label} />
				{/if}
				<TextField
					label={t('plans.gift.message')}
					multiline
					rows={2}
					maxlength={GIFT_MESSAGE_MAX}
					bind:value={message}
				/>
			</div>
			<div class="column">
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
				<Button variant="accent" onclick={pay} disabled={busy || !ready}
					>{t('plans.buy.pay')}</Button
				>
				<p>{t('plans.gift.small')}</p>
			</div>
		</div>
	{/if}
</BottomSheet>

<style>
	.gift {
		display: grid;
		gap: var(--space-4);
		padding-block-end: var(--space-2);
	}
	.column {
		display: grid;
		gap: var(--space-4);
		align-content: start;
		min-width: 0;
	}
	@media (min-width: 48rem) {
		.gift {
			grid-template-columns: 1fr 1fr;
			gap: var(--space-5);
		}
	}
	p {
		margin: 0;
		font-size: 0.9rem;
		color: var(--on-surface-muted);
	}
</style>
