<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { PAID_HASH, type PaymentsStatus } from '#lib/core/payments/payments-api.ts';
	import type { RefundQuote } from '#lib/core/payments/refunds.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import CancelPlanSheet from './CancelPlanSheet.svelte';
	import { money, payments, priceOf } from './payments-client.ts';
	import { givenWords } from '#lib/features/admin/act-words.ts';
	import { planName } from './plan-names.ts';

	/** The account's plan, on the Account page. Every row is always in place, so none moves. */
	let status = $state.raw<PaymentsStatus>();
	let line = $state(t('account.loading'));
	let busy = $state(false);
	let canceling = $state(false);
	let quote = $state.raw<RefundQuote | null>(null);

	/** The account's type follows the plan, beside this card and wherever else it shows. */
	function take(newest: PaymentsStatus | undefined): void {
		status = newest;
		account.planIs(newest?.subscribed ?? false);
	}

	const mine = $derived(status?.subscribed ? status.subscription : undefined);
	/** Pro an admin gave it, which nothing is paid for. */
	const given = $derived(account.user?.given);
	const offer = $derived(status?.plans.find(({ plan }) => plan === mine?.plan));
	const every = $derived(offer?.every ?? (mine?.plan === 'yearly' ? 'year' : 'month'));
	const day = (at: number) => intl.date(at, { day: 'numeric', month: 'short', year: 'numeric' });

	const next = $derived.by(() => {
		if (!mine) return given ? givenWords(given) : line;
		const date = day(mine.paidUntil);
		if (mine.state === 'late') return t('plans.mine.late');
		if (mine.cancels) return t('plans.mine.ends', { date });
		if (!offer) return t('plans.mine.renews', { date });
		return t('plans.mine.next', {
			price: money(priceOf(offer, mine.coversFees), offer.currency),
			date
		});
	});

	/** The payment company says a moment after someone comes back that they paid. */
	const RECHECKS_MS = [2000, 4000, 8000, 16_000];

	onMount(() => {
		let gone = false;
		const paid = location.hash.startsWith(PAID_HASH);
		if (paid) history.replaceState(history.state, '', location.pathname);
		async function load(waits: readonly number[]): Promise<void> {
			try {
				take(await payments.status());
				const waiting = !status?.subscribed && waits.length > 0;
				line = waiting ? t('plans.mine.waiting') : t('plans.mine.free');
				if (!waiting) return;
			} catch (e) {
				line = e instanceof Error ? e.message : String(e);
				if (!waits.length) return;
			}
			await new Promise((done) => setTimeout(done, waits[0]));
			if (!gone) await load(waits.slice(1));
		}
		void load(paid ? RECHECKS_MS : []);
		return () => (gone = true);
	});

	async function act(action: () => Promise<void>): Promise<void> {
		busy = true;
		try {
			await action();
		} catch (e) {
			toast(t('plans.mine.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			busy = false;
		}
	}

	/** Asked before the sheet opens, so its amounts are there from the start. */
	const askCancel = () =>
		act(async () => {
			quote = (await payments.refund()).refund;
			canceling = true;
		});
	const cover = (covers: boolean) =>
		act(async () => {
			take(await payments.coverFees(covers));
		});
	const manage = () =>
		act(async () => {
			location.assign((await payments.manage()).url);
		});
</script>

<PageSection title={t('plans.mine.title')} card>
	<div class="rows">
		<SettingRow
			label={mine ? planName(every) : t(given ? 'plans.pro' : 'plans.free')}
			description={next}
			descriptionTestid="account-plan"
		>
			{#snippet control()}
				{#if mine}
					<Button variant="quiet" onclick={askCancel} disabled={busy}>{t('plans.end.title')}</Button
					>
				{:else}
					<Button variant="quiet" href={resolve('/plans')}>{t('plans.mine.see')}</Button>
				{/if}
			{/snippet}
		</SettingRow>
		<SettingRow
			label={t('plans.buy.cover')}
			description={offer?.covering
				? t('plans.mine.coverLine', { amount: money(offer.covering.fee, offer.currency) })
				: t('common.none')}
		>
			{#snippet control()}
				<!-- Stopping is always possible; starting only where it is offered. -->
				<Toggle
					label={t('plans.buy.cover')}
					hideLabel
					checked={mine?.coversFees ?? false}
					onChange={cover}
					disabled={busy || !mine || mine.cancels || (!offer?.covering && !mine.coversFees)}
				/>
			{/snippet}
		</SettingRow>
		<SettingRow
			label={t('plans.mine.receipts')}
			description={mine?.manageable ? t('plans.mine.receiptsLine') : t('common.none')}
		>
			{#snippet control()}
				<Button
					variant="quiet"
					aria-label={t('plans.mine.receipts')}
					onclick={manage}
					disabled={busy || !mine?.manageable}>{t('plans.mine.open')}</Button
				>
			{/snippet}
		</SettingRow>
	</div>
</PageSection>

{#if mine}
	{#key quote}
		<CancelPlanSheet bind:open={canceling} subscription={mine} {quote} onDone={take} />
	{/key}
{/if}

<style>
	.rows {
		display: grid;
	}
</style>
