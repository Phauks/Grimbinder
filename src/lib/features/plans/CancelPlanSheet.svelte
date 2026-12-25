<script lang="ts">
	import type { PaymentsStatus } from '#lib/core/payments/payments-api.ts';
	import { FILE_ROOM, PRO_MONTH } from '#lib/core/payments/plans.ts';
	import { peopleOn } from '#lib/core/payments/shared-plan.ts';
	import type { RefundQuote } from '#lib/core/payments/refunds.ts';
	import { formatBytes } from '#lib/i18n/bytes.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { money, payments } from './payments-client.ts';
	import Receipt, { type ReceiptLine } from './Receipt.svelte';

	interface Props {
		open?: boolean;
		subscription: NonNullable<PaymentsStatus['subscription']>;
		/** What ending it now gives back; null when nothing was ever paid. */
		quote: RefundQuote | null;
		onDone: (status: PaymentsStatus) => void;
	}
	let { open = $bindable(false), subscription, quote, onDone }: Props = $props();

	/** Asked again when the amount changed while they looked at it. */
	let newer = $state.raw<RefundQuote | null>();
	const refund = $derived(newer === undefined ? quote : newer);
	const back = $derived(refund?.back ?? 0);
	const cents = (amount: number) => money(amount, refund?.currency ?? PRO_MONTH.currency);
	const day = (at: number) => intl.date(at, { day: 'numeric', month: 'short', year: 'numeric' });

	let picked = $state<'now' | 'later'>();
	// Money back is the likelier wish; with none, keeping the time paid for costs nothing.
	const choice = $derived(picked ?? (back > 0 || subscription.cancels ? 'now' : 'later'));
	let busy = $state(false);

	/** What was paid, less each part that doesn't come back: they add up to the total. */
	const lines = $derived.by((): ReceiptLine[] => {
		if (!refund) return [];
		const { paidAt, paid, months, refunded } = refund;
		return [
			{ label: t('plans.end.paid', { date: day(paidAt) }), amount: cents(paid) },
			...(months && months.of > 1
				? [{ label: t('plans.end.used', months), amount: cents(back + refunded - paid) }]
				: []),
			...(refunded ? [{ label: t('plans.end.refunded'), amount: cents(-refunded) }] : [])
		];
	});

	async function confirm(): Promise<void> {
		busy = true;
		try {
			const status =
				choice === 'now' ? await payments.refundAndEnd(back) : await payments.stopRenewing();
			if (status) {
				open = false;
				toast(choice === 'now' ? t('plans.end.ended') : t('plans.end.stopped'));
				onDone(status);
			} else {
				newer = (await payments.refund()).refund;
				toast(t('plans.end.changed'));
			}
		} catch (e) {
			toast(t('plans.end.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			busy = false;
		}
	}
</script>

<BottomSheet bind:open title={t('plans.end.title')}>
	<div class="end">
		<!-- eslint-disable-next-line grim/dropdown-choice -- as in the mockup shown with the refund rule Trevor picked (2026-12-22): what each gives back shows at once -->
		<ChoiceGroup
			label={t('plans.end.when')}
			hideLabel
			layout="list"
			value={choice}
			options={[
				{ value: 'now', label: t('plans.end.now') },
				{ value: 'later', label: t('plans.end.later') }
			]}
			onChange={(value) => (picked = value)}
		>
			{#snippet item({ value, label })}
				<span class="option">
					<span>{label}</span>
					<span class="detail">
						{#if value === 'later'}
							{t('plans.end.keep', { date: day(subscription.paidUntil) })}
						{:else if refund?.months && !back}
							{t('plans.end.tooLate', { amount: cents(0) })}
						{:else}
							{t('plans.end.back', { amount: cents(back) })}
						{/if}
					</span>
				</span>
			{/snippet}
		</ChoiceGroup>
		<Receipt
			{lines}
			total={{ label: t('plans.end.toCard'), amount: cents(choice === 'now' ? back : 0) }}
		/>
		<p>
			{t('plans.end.files', { size: formatBytes(FILE_ROOM.free) })}
			{#if peopleOn(subscription.plan) > 1}{t('plans.end.shared')}{/if}
		</p>
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={confirm}
			disabled={busy || (choice === 'later' && subscription.cancels)}
			danger
		/>
	</div>
</BottomSheet>

<style>
	.end {
		display: grid;
		gap: var(--space-4);
		padding-block-end: var(--space-2);
	}
	.option {
		display: grid;
		padding-block: var(--space-1);
	}
	.detail,
	p {
		margin: 0;
		font-size: 0.95rem;
		color: var(--on-surface-muted);
	}
</style>
