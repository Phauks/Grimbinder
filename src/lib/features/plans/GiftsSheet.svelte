<script lang="ts">
	import type { GiftsStatus } from '#lib/core/payments/payments-api.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { money, payments } from './payments-client.ts';
	import { giftLength } from './plan-names.ts';

	type Gift = GiftsStatus['given'][number];
	interface Props {
		open?: boolean;
		given: readonly Gift[];
		onDone: (gifts: GiftsStatus) => void;
	}
	let { open = $bindable(false), given, onDone }: Props = $props();

	/** Kept while the question closes, so its words don't vanish first. */
	let asked = $state.raw<Gift>();
	let asking = $state(false);
	let busy = $state(false);
	const nameOf = ({ to, support }: Gift) =>
		support ? t('plans.gifts.own') : to || t('plans.gifts.unnamed');

	async function refund({ id }: Gift): Promise<void> {
		busy = true;
		try {
			onDone(await payments.refundGift(id));
			toast(t('plans.gifts.refunding'));
		} catch (e) {
			toast(t('plans.gifts.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			busy = false;
		}
	}
</script>

<!-- What the account bought for friends or gave to support the app, each with its refund while there still is one. -->
<BottomSheet bind:open title={t('plans.gifts')}>
	<ul data-testid="gifts-given">
		{#each given as gift (gift.id)}
			{@const { months, paidAt, paid, currency, refunded, back } = gift}
			<ItemRow
				icon="gift"
				name={nameOf(gift)}
				line={t('plans.gifts.line', {
					length: giftLength(months),
					price: money(paid, currency),
					date: intl.date(paidAt, { day: 'numeric', month: 'short', year: 'numeric' })
				})}
			>
				{#snippet state()}{#if refunded}{t('plans.gifts.refunded')}{/if}{/snippet}
				{#snippet end()}
					{#if back !== undefined}
						<Button
							variant="quiet"
							aria-label={gift.support
								? t('plans.gifts.refundOwn')
								: t('plans.gifts.refundOf', { name: nameOf(gift) })}
							disabled={busy}
							onclick={() => {
								asked = gift;
								asking = true;
							}}>{t('plans.gifts.refund')}</Button
						>
					{/if}
				{/snippet}
			</ItemRow>
		{/each}
	</ul>
	<p>{t('plans.gifts.small')}</p>
</BottomSheet>

{#if asked}
	{@const gift = asked}
	<ConfirmDialog
		bind:open={asking}
		title={t(gift.support ? 'plans.gifts.askOwn' : 'plans.gifts.ask')}
		description={t(gift.support ? 'plans.gifts.askOwnText' : 'plans.gifts.askText', {
			amount: money(gift.back ?? 0, gift.currency),
			name: nameOf(gift)
		})}
		danger
		onConfirm={() => refund(gift)}
	/>
{/if}

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	p {
		margin-block: var(--space-3) var(--space-2);
		font-size: 0.9rem;
		color: var(--on-surface-muted);
	}
</style>
