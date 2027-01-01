<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import {
		CANCEL_HASH,
		GAVE_HASH,
		GAVE_LINK_HASH,
		PAID_HASH,
		THANKS_HASH,
		type GiftsStatus,
		type PaymentsStatus
	} from '#lib/core/payments/payments-api.ts';
	import type { RefundQuote } from '#lib/core/payments/refunds.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import CancelPlanSheet from './CancelPlanSheet.svelte';
	import GiftsSheet from './GiftsSheet.svelte';
	import SharePlanSheet from './SharePlanSheet.svelte';
	import { money, payments, priceOf } from './payments-client.ts';
	import { givenWords } from '#lib/features/admin/act-words.ts';
	import { giftLength, planName } from './plan-names.ts';

	/** The account's plan, on the Account page. Every row is always in place, so none moves. */
	let status = $state.raw<PaymentsStatus>();
	let line = $state(t('account.loading'));
	let busy = $state(false);
	let canceling = $state(false);
	let quote = $state.raw<RefundQuote | null>(null);
	/** What it bought for friends (Trevor, 2026-12-24). */
	let gifts = $state.raw<GiftsStatus>();
	let showingGifts = $state(false);
	/** The gift behind a link whose card shows: the one just paid for, or picked under Gifts. */
	let carded = $state.raw<GiftsStatus['given'][number]>();
	let showingCard = $state(false);
	function showCard(gift: GiftsStatus['given'][number]): void {
		carded = gift;
		showingCard = true;
	}
	let sharing = $state(false);
	let leaving = $state(false);

	/** The account's type follows the plan, beside this card and wherever else it shows. */
	function take(newest: PaymentsStatus | undefined): void {
		status = newest;
		account.planIs(newest?.subscribed ?? false);
	}

	const mine = $derived(status?.subscribed ? status.subscription : undefined);
	/** Pro an admin gave it, which nothing is paid for. */
	const given = $derived(account.user?.given);
	/** A friend's plan it is on, which it can leave whatever other Pro it has. */
	const onPlan = $derived(account.user?.onPlan);
	/** That plan is the Pro it has now, so the first row is about it; otherwise the second is. */
	const leaveFirst = $derived(!mine && given?.shared === true);
	const offer = $derived(status?.plans.find(({ plan }) => plan === mine?.plan));
	const every = $derived(offer?.every ?? (mine?.plan.startsWith('yearly') ? 'year' : 'month'));
	const day = (at: number) => intl.date(at, { day: 'numeric', month: 'short', year: 'numeric' });

	const next = $derived.by(() => {
		if (!mine) return given ? givenWords(given) : line;
		const date = day(mine.paidUntil);
		if (mine.state === 'late') return t('plans.mine.late');
		if (mine.cancels) return t('plans.mine.ends', { date });
		if (mine.trial && offer) {
			const price = money(priceOf(offer, mine.coversFees), offer.currency);
			return t('plans.trial.then', { date, price });
		}
		if (!offer) return t('plans.mine.renews', { date });
		return t('plans.mine.next', {
			price: money(priceOf(offer, mine.coversFees), offer.currency),
			date
		});
	});

	/** Everyone on the plan it shares, itself first. */
	const sharedLine = $derived.by(() => {
		const shared = status?.shared;
		if (!shared) {
			if (!onPlan || leaveFirst) return t('common.none');
			return t('plans.given.shared', { name: onPlan.from || t('plans.gifts.friend') });
		}
		const names = shared.people.map(({ username }) => username || t('friends.noUsername'));
		return t('plans.share.line', {
			names: intl.list([t('plans.share.you'), ...names]),
			count: shared.places - names.length
		});
	});

	/** A friend's gift that waits its turn, or how many it gave. */
	const giftsLine = $derived.by(() => {
		const waiting = account.user?.gift;
		if (waiting?.support) {
			return t('plans.gifts.waitingOwn', { length: giftLength(waiting.months) });
		}
		if (waiting) {
			return t('plans.gifts.waiting', {
				length: giftLength(waiting.months),
				name: waiting.from || t('plans.gifts.friend')
			});
		}
		const count = gifts?.given.length;
		return count ? t('plans.gifts.given', { count }) : t('common.none');
	});

	/** The payment company says a moment after someone comes back that they paid. */
	const RECHECKS_MS = [2000, 4000, 8000, 16_000];

	onMount(() => {
		let gone = false;
		const paid = location.hash.startsWith(PAID_HASH);
		const gave = location.hash.startsWith(GAVE_HASH);
		const thanks = location.hash.startsWith(THANKS_HASH);
		/** Our own id for a gift by link that was just paid for, whose card opens once it is there. */
		let awaited = location.hash.startsWith(GAVE_LINK_HASH)
			? location.hash.slice(GAVE_LINK_HASH.length).split('/')[0]
			: undefined;
		if (gave) toast(t(awaited ? 'plans.gifts.paidLink' : 'plans.gifts.paid'));
		if (thanks) toast(t('support.paid'));
		const cancels = location.hash === CANCEL_HASH;
		if (paid || gave || thanks || cancels)
			history.replaceState(history.state, '', location.pathname);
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
		/** Read again for a while after a payment, until the new gift is there. */
		async function loadGifts(waits: readonly number[]): Promise<void> {
			// Left as it is when payments can't be reached: the row says None.
			const newest = await payments.gifts().catch(() => undefined);
			if (gone) return;
			gifts = newest ?? gifts;
			const ready = awaited && gifts?.given.find((gift) => gift.open?.order === awaited);
			if (ready) {
				awaited = undefined;
				showCard(ready);
			}
			// The Pro it gives is the account's own.
			if (thanks) await account.refresh().catch(() => undefined);
			if (!waits.length) return;
			await new Promise((done) => setTimeout(done, waits[0]));
			if (!gone) await loadGifts(waits.slice(1));
		}
		void load(paid ? RECHECKS_MS : []).then(() => {
			if (cancels && !gone && mine && !(mine.trial && mine.cancels)) void askCancel();
		});
		void loadGifts(gave || thanks ? RECHECKS_MS : []);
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
			// Nothing was paid for a trial, so there is nothing to give back.
			quote = mine?.trial ? null : (await payments.refund()).refund;
			canceling = true;
		});
	const endTrial = () =>
		act(async () => {
			take(await payments.stopRenewing());
			toast(t('plans.trial.stopped'));
		});
	const cover = (covers: boolean) =>
		act(async () => {
			take(await payments.coverFees(covers));
		});
	const leave = () =>
		act(async () => {
			take(await payments.leaveShared());
			await account.refresh();
			toast(t('plans.share.gone'));
		});
	const manage = () =>
		act(async () => {
			location.assign((await payments.manage()).url);
		});
</script>

{#snippet leaveButton()}
	<Button variant="quiet" onclick={() => (leaving = true)} disabled={busy}
		>{t('plans.share.leave')}</Button
	>
{/snippet}

<PageSection title={t('plans.mine.title')} card>
	<div class="rows">
		<SettingRow
			label={mine?.trial
				? t('plans.trial.name')
				: mine
					? planName({ plan: mine.plan, every })
					: t(given ? 'plans.pro' : 'plans.free')}
			description={next}
			descriptionTestid="account-plan"
		>
			{#snippet control()}
				{#if mine}
					<Button
						variant="quiet"
						onclick={askCancel}
						disabled={busy || (mine.trial && mine.cancels)}
						>{mine.trial ? t('plans.trial.cancel') : t('plans.end.title')}</Button
					>
				{:else if leaveFirst}
					{@render leaveButton()}
				{:else}
					<Button variant="quiet" href={resolve('/plans')}>{t('plans.mine.see')}</Button>
				{/if}
			{/snippet}
		</SettingRow>
		<SettingRow
			label={t('plans.share.title')}
			description={sharedLine}
			descriptionTestid="account-shared"
		>
			{#snippet control()}
				{#if onPlan && !leaveFirst}{@render leaveButton()}{/if}
				{#if status?.shared || !onPlan || leaveFirst}
					<Button
						variant="quiet"
						aria-label={t('plans.share.title')}
						onclick={() => (sharing = true)}
						disabled={!status?.shared}>{t('plans.share.choose')}</Button
					>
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
		<SettingRow label={t('plans.gifts')} description={giftsLine} descriptionTestid="account-gifts">
			{#snippet control()}
				<Button
					variant="quiet"
					aria-label={t('plans.gifts')}
					onclick={() => (showingGifts = true)}
					disabled={!gifts?.given.length}>{t('plans.mine.open')}</Button
				>
			{/snippet}
		</SettingRow>
	</div>
</PageSection>

<GiftsSheet
	bind:open={showingGifts}
	given={gifts?.given ?? []}
	onDone={(newest) => (gifts = newest)}
	onCard={showCard}
/>
{#if carded}
	<LazyDialog
		load={() => import('./GiftReadySheet.svelte')}
		bind:open={showingCard}
		gift={carded}
	/>
{/if}
{#if status?.shared}
	<SharePlanSheet bind:open={sharing} shared={status.shared} onDone={take} />
{/if}
{#if onPlan}
	<ConfirmDialog
		bind:open={leaving}
		title={t('plans.share.ask')}
		description={t('plans.share.askText', { name: onPlan.from || t('plans.gifts.friend') })}
		danger
		onConfirm={leave}
	/>
{/if}
{#if mine?.trial}
	<ConfirmDialog
		bind:open={canceling}
		title={t('plans.trial.ask')}
		description={t('plans.trial.askText', { date: day(mine.paidUntil) })}
		danger
		onConfirm={endTrial}
	/>
{:else if mine}
	{#key quote}
		<CancelPlanSheet bind:open={canceling} subscription={mine} {quote} onDone={take} />
	{/key}
{/if}

<style>
	.rows {
		display: grid;
	}
</style>
