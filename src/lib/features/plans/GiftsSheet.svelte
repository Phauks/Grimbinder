<script lang="ts">
	import type { GiftsStatus } from '#lib/core/payments/payments-api.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import { giftLink } from '#lib/core/payments/open-gifts.ts';
	import { copyText } from '#lib/ui/clipboard.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Menu, { type MenuEntry } from '#lib/ui/primitives/Menu.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { money, payments } from './payments-client.ts';
	import { giftLength } from './plan-names.ts';

	type Gift = GiftsStatus['given'][number];
	interface Props {
		open?: boolean;
		given: readonly Gift[];
		onDone: (gifts: GiftsStatus) => void;
		/** Shows the card of a gift behind a link. */
		onCard: (gift: Gift) => void;
	}
	let { open = $bindable(false), given, onDone, onCard }: Props = $props();

	/** Kept while the question closes, so its words don't vanish first. */
	let asked = $state.raw<Gift>();
	let asking = $state(false);
	let busy = $state(false);
	function nameOf({ to, support, open: link }: Gift): string {
		if (support) return t('plans.gifts.own');
		if (!link) return to || t('plans.gifts.unnamed');
		return link.for || t(link.way === 'email' ? 'plans.gifts.byEmail' : 'plans.gifts.link');
	}
	function stateOf({ to, support, refunded, open: link }: Gift): string {
		if (refunded) return t('plans.gifts.refunded');
		if (support) return '';
		if (!link) return t('plans.gifts.told');
		if (link.used) return to ? t('plans.gifts.usedBy', { name: to }) : t('plans.gifts.used');
		return t(link.unsent ? 'plans.gifts.unsent' : 'plans.gifts.unused');
	}

	/** What can still be done with one: nothing once it is someone's to keep. */
	function actionsOf(gift: Gift): MenuEntry[] {
		const secret = gift.open?.secret;
		const actions: MenuEntry[] = [];
		if (gift.open?.canSend) {
			const onSelect = () => void send(gift);
			actions.push({ value: 'send', label: t('plans.gifts.send'), icon: 'messages', onSelect });
		}
		if (secret) {
			const failed = [t('plans.gifts.copyFailed')] as const;
			actions.push({
				value: 'copy',
				label: t('plans.gifts.copy'),
				icon: 'copy',
				onSelect: () => void copyText(giftLink(location.origin, secret), { failed })
			});
			const onSelect = () => onCard(gift);
			actions.push({ value: 'print', label: t('plans.gifts.print'), icon: 'print', onSelect });
		}
		if (gift.back !== undefined) {
			actions.push({
				value: 'refund',
				label: t('plans.gifts.refund'),
				icon: 'undo',
				danger: true,
				onSelect: () => {
					asked = gift;
					asking = true;
				}
			});
		}
		return actions.map((each) => ({ ...each, disabled: busy }));
	}
	function askedText(gift: Gift): string {
		const amount = money(gift.back ?? 0, gift.currency);
		if (gift.support) return t('plans.gifts.askOwnText', { amount });
		if (gift.open && !gift.open.used) return t('plans.gifts.askUnused', { amount });
		const name = gift.to || t('plans.gifts.friend');
		return t('plans.gifts.askText', { amount, name });
	}

	async function send({ id }: Gift): Promise<void> {
		busy = true;
		try {
			onDone(await payments.sendGift(id));
			toast(t('plans.gifts.sent'));
		} catch (e) {
			toast(t('plans.gifts.sendFailed'), e instanceof Error ? e.message : String(e));
		} finally {
			busy = false;
		}
	}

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

<!-- What the account bought for others or gave to support the app, each with its refund while there still is one. -->
<BottomSheet bind:open title={t('plans.gifts')}>
	<ul data-testid="gifts-given">
		{#each given as gift (gift.id)}
			{@const { months, paidAt, paid, currency } = gift}
			{@const actions = actionsOf(gift)}
			<ItemRow
				wrap
				icon="gift"
				name={nameOf(gift)}
				line={t('plans.gifts.line', {
					length: giftLength(months),
					price: money(paid, currency),
					date: intl.date(paidAt, { day: 'numeric', month: 'short', year: 'numeric' })
				})}
			>
				{#snippet state()}{stateOf(gift)}{/snippet}
				{#snippet end()}
					{#if actions.length}
						<Menu
							label={gift.support
								? t('plans.gifts.actionsOwn')
								: t('plans.gifts.actions', { name: nameOf(gift) })}
							items={actions}
						/>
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
		description={askedText(gift)}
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
