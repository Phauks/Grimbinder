<script lang="ts">
	import { AGES } from '#lib/core/ages.ts';
	import type { PaymentsStatus } from '#lib/core/payments/payments-api.ts';
	import {
		FILE_ROOM,
		HELPER_ASKS,
		PLANS_OPEN,
		PRO_MONTH,
		SHARED_MONTH
	} from '#lib/core/payments/plans.ts';
	import { peopleOn } from '#lib/core/payments/shared-plan.ts';
	import { isSupport, SUPPORT_OPEN } from '#lib/core/payments/support.ts';
	import { TRIAL_DAYS } from '#lib/core/payments/trials.ts';
	import { resolve } from '$app/paths';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { formatBytes } from '#lib/i18n/bytes.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import ComparisonTable, { type ComparisonRow } from '#lib/ui/table/ComparisonTable.svelte';
	import { payments, wholeMoney } from './payments-client.ts';
	import SubscribeSheet from './SubscribeSheet.svelte';

	// Plans, at /plans: Free Forever beside Pro as one table (Trevor, 2026-12-22: "make table
	// matrix instead of cards"). Admins only until core/payments/plans.ts opens it.
	const price = (cents: number) => wholeMoney(cents, PRO_MONTH.currency);

	let status = $state.raw<PaymentsStatus>();
	let buying = $state(false);
	let giving = $state(false);
	let trying = $state(false);
	/** What is on sale opens once it is read for the account. */
	async function signInFor(trial: boolean) {
		if (!(await ensureSignedIn(t('plans.signIn')))) return;
		if (trial) trying = true;
		else buying = true;
	}
	/** Nothing for someone who has Pro already. */
	const offers = $derived(
		status && !status.subscribed ? status.plans.filter(({ plan }) => !isSupport(plan)) : []
	);
	const trialOf = $derived(
		status?.trial === 'open'
			? offers.find(({ plan, every }) => every === 'month' && peopleOn(plan) === 1)
			: undefined
	);
	$effect(() => {
		if (account.status !== 'signed-in' || !(PLANS_OPEN || account.admin)) return;
		// Left as it is when payments can't be reached: the button stays off.
		payments.status().then(
			(now) => (status = now),
			() => {}
		);
	});

	/**
	 * A row: what it is, then what each plan has of it; `true` is a tick. What Pro adds to a game
	 * reaches everyone in it while one Pro member plays (Trevor, 2026-12-22); what it adds to an
	 * account, its asks of the AI Helper, its files and its mark, stays with whoever pays.
	 */
	const adds = $derived<ComparisonRow[]>([
		[t('plans.video'), t('plans.video.free'), t('plans.video.pro')],
		[t('plans.record'), false, t('plans.record.pro')],
		[t('plans.helper', { age: AGES.helper }), false, t('plans.helper.pro', { count: HELPER_ASKS })],
		[t('plans.files'), formatBytes(FILE_ROOM.free), formatBytes(FILE_ROOM.pro)],
		[t('plans.mark'), false, t('plans.mark.pro')]
	]);
	const both = $derived(
		[
			t('plans.games'),
			t('plans.run'),
			t('plans.rooms'),
			t('plans.make'),
			t('plans.workshop'),
			t('plans.groups'),
			t('plans.devices')
		].map((label): ComparisonRow => [label, true, true])
	);
</script>

{#snippet free()}
	<span class="name">{t('plans.free')}</span>
	<span class="price">{price(0)}</span>
	<span class="per">{t('plans.free.per')}</span>
{/snippet}

{#snippet pro()}
	<span class="name">{t('plans.pro')}</span>
	<span class="price">{price(PRO_MONTH.amount)}</span>
	<span class="per">{t('plans.pro.per')}</span>
	<span class="per"
		>{t('plans.pro.shared', {
			price: price(SHARED_MONTH.amount),
			count: SHARED_MONTH.people
		})}</span
	>
{/snippet}

<Page title={t('plans.title')}>
	{#if PLANS_OPEN || account.admin}
		<div class="plans">
			<p>{t('plans.intro')}</p>
			<!-- What differs first; the rest is the same in both. -->
			<ComparisonTable
				strong
				caption={t('plans.compare')}
				first={free}
				second={pro}
				groups={[
					{ title: t('plans.adds'), rows: adds },
					{ title: t('plans.both'), rows: both }
				]}
			/>
			<!-- Always in place, and disabled while nothing is on sale. -->
			<div class="get">
				{#if account.status === 'signed-in'}
					<Button icon="friends" onclick={() => (giving = true)} disabled={!status?.plans.length}
						>{t('plans.gift.title')}</Button
					>
					<Button onclick={() => (buying = true)} disabled={!offers.length}
						>{status?.subscribed ? t('plans.have') : t('plans.get')}</Button
					>
					<Button variant="accent" onclick={() => (trying = true)} disabled={!trialOf}
						>{status?.trial === 'full'
							? t('plans.trial.full')
							: t('plans.trial.title', { count: TRIAL_DAYS })}</Button
					>
				{:else}
					<Button onclick={() => signInFor(false)}>{t('plans.get')}</Button>
					<Button variant="accent" onclick={() => signInFor(true)}
						>{t('plans.trial.title', { count: TRIAL_DAYS })}</Button
					>
				{/if}
			</div>
			<p class="small">{t('plans.small')}</p>
			{#if SUPPORT_OPEN || account.admin}
				<div class="get">
					<Button href={resolve('/sponsor')}>{t('support.more')}</Button>
				</div>
			{/if}
		</div>
		<LazyDialog load={() => import('./GiftSheet.svelte')} bind:open={giving} />
		{#if offers.length}<SubscribeSheet bind:open={buying} {offers} />{/if}
		<LazyDialog
			load={() => import('./TrialSheet.svelte')}
			bind:open={() => trying && trialOf !== undefined, (value) => (trying = value)}
			offer={trialOf!}
		/>
	{:else}
		<NoneState text={t('plans.notOpen')} />
	{/if}
</Page>

<style>
	.plans {
		display: grid;
		gap: var(--space-4);
		max-width: 52rem;
		padding-block: var(--space-3);
	}
	p {
		margin: 0;
	}
	.name,
	.price,
	.per {
		display: block;
	}
	.price {
		font-size: 2.1rem;
		line-height: 1.15;
		color: var(--heading);
	}
	.per {
		font-size: 0.85rem;
		font-weight: var(--text-weight);
		color: var(--on-surface-muted);
	}
	.get {
		display: grid;
		gap: var(--space-3);
	}
	.small {
		font-size: 0.9rem;
		color: var(--on-surface-muted);
	}
	@media (min-width: 40rem) {
		.get {
			grid-auto-flow: column;
			justify-content: end;
		}
	}
</style>
