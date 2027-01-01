<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { BRAND } from '#lib/core/brand.ts';
	import { REPORTS_TO_HIDE } from '#lib/core/forum/forum.ts';
	import { FILE_ROOM } from '#lib/core/payments/plans.ts';
	import { givenWords, reasonWords, untilWords } from '#lib/features/admin/act-words.ts';
	import { formatBytes } from '#lib/i18n/bytes.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { money } from '#lib/features/plans/payments-client.ts';
	import { giftLength } from '#lib/features/plans/plan-names.ts';
	import { account } from './account.svelte.ts';
	import { accountApi } from './account-api.ts';
	import type { AccountNotice } from '#lib/core/protocol/account/notices.ts';

	/**
	 * What an admin decided about this account, or about a report it sent, until the person reads
	 * it (notices.ts). One at a time, the oldest first. The root layout loads it once one waits, as
	 * few people ever have one.
	 */
	interface Props {
		/** Whether a notice waits. */
		open?: boolean;
	}
	let { open = $bindable(false) }: Props = $props();

	const next = $derived(account.user?.notices?.[0]);
	/** The one closed here, so it doesn't come back while the server hears of it. */
	let closed = $state<number>();
	const showing = $derived(open && next !== undefined && next.id !== closed);
	/** Kept while the dialog closes, so its words don't vanish first. */
	let notice = $state.raw<AccountNotice>();
	$effect(() => {
		if (next) notice = next;
	});

	const title = $derived.by(() => {
		if (!notice) return '';
		if ('report' in notice) {
			return t(notice.acted ? 'account.notice.reportActed' : 'account.notice.reportNothing');
		}
		if ('hidden' in notice) return t('account.notice.hidden');
		if ('trial' in notice) {
			return t(notice.trial === 'ends' ? 'account.notice.trialEnds' : 'account.notice.trialUsed');
		}
		if ('picture' in notice) {
			return t(
				notice.picture === 'held' ? 'account.notice.pictureHeld' : 'account.notice.pictureRemoved'
			);
		}
		if ('closedGroup' in notice) return t('account.notice.groupClosed');
		if ('event' in notice)
			return t(
				notice.edited
					? 'account.notice.eventEdited'
					: notice.added
						? 'account.notice.eventAdded'
						: 'account.notice.eventDeclined'
			);
		const { action, group, from, shared, support, fromCode } = notice;
		if (support && (action === 'give-pro' || action === 'take-pro'))
			return t(`account.notice.${action}Support`);
		if (from !== undefined && (action === 'give-pro' || action === 'take-pro'))
			return t(`account.notice.${action}${shared ? 'Shared' : 'Gift'}`, {
				name: from || t('plans.gifts.friend')
			});
		if (fromCode) return t('account.notice.give-proCode');
		if (group && (action === 'give-pro' || action === 'take-pro'))
			return t(`account.notice.${action}Group`, { group });
		return t(`account.notice.${action}`);
	});

	function isOpen(): boolean {
		return showing;
	}
	function setOpen(value: boolean): void {
		if (value || !next) return;
		closed = next.id;
		// Not heard, it shows again when the app next opens, which is better than never read.
		accountApi.noticeSeen(next.id).then(
			(user) => account.updated(user),
			() => undefined
		);
	}
</script>

<Dialog bind:open={isOpen, setOpen} {title}>
	{#if notice}
		<div class="notice" data-testid="account-notice">
			{#if 'report' in notice}
				<p>
					{t(notice.acted ? 'account.notice.reportActedText' : 'account.notice.reportNothingText', {
						id: notice.report,
						date: intl.date(notice.at)
					})}
				</p>
			{:else if 'hidden' in notice}
				<p>{t('account.notice.hiddenText', { count: REPORTS_TO_HIDE })}</p>
			{:else if 'trial' in notice}
				<p>
					{notice.trial === 'ends'
						? t('account.notice.trialEndsText', {
								date: intl.date(notice.until),
								price: money(notice.amount, notice.currency)
							})
						: t('account.notice.trialUsedText')}
				</p>
			{:else if 'picture' in notice}
				<p>
					{#if notice.table}
						{t(
							notice.picture === 'removed'
								? 'account.notice.pictureRemovedTableText'
								: 'account.notice.pictureHeldTableText'
						)}
					{:else if notice.picture === 'removed'}
						{t('account.notice.pictureRemovedText')}
					{:else if notice.item}
						{t('account.notice.pictureHeldItemText', { item: notice.item })}
					{:else}
						{t('account.notice.pictureHeldText')}
					{/if}
				</p>
				{#if notice.rule}
					<dl>
						<dt>{t('act.rule')}</dt>
						<dd>{reasonWords(notice.rule)}</dd>
					</dl>
				{/if}
			{:else if 'closedGroup' in notice}
				<p>{t('account.notice.groupClosedText', { name: notice.closedGroup })}</p>
			{:else if 'event' in notice}
				<p>
					{t(
						notice.edited
							? 'account.notice.eventEditedText'
							: notice.added
								? 'account.notice.eventAddedText'
								: 'account.notice.eventDeclinedText',
						{ name: notice.event }
					)}
				</p>
			{:else}
				<p>
					{#if notice.action === 'suspend'}<strong>{untilWords(notice.until ?? null)}</strong>{/if}
					{t(`account.notice.${notice.action}Text`, { size: formatBytes(FILE_ROOM.pro) })}
				</p>
				{#if notice.rule}
					<dl>
						<dt>{t('act.rule')}</dt>
						<dd>{reasonWords(notice.rule)}</dd>
						<dt>{t('account.notice.what')}</dt>
						<dd>{notice.reason}</dd>
					</dl>
					<p class="muted">
						{t(notice.reported ? 'account.notice.reported' : 'account.notice.found')}
						{t('account.notice.person')}
					</p>
				{:else if notice.shared && notice.action === 'give-pro'}
					<p class="muted">
						{t('account.notice.give-proSharedHow', {
							name: notice.from || t('plans.gifts.friend')
						})}
					</p>
				{:else if notice.months}
					{#if notice.message}<p>“{notice.message}”</p>{/if}
					<dl>
						<dt>{t('account.notice.howLong')}</dt>
						<dd>
							{notice.until
								? t('account.notice.giftUntil', {
										length: giftLength(notice.months),
										date: intl.date(notice.until)
									})
								: t('account.notice.giftWaits', { length: giftLength(notice.months) })}
						</dd>
					</dl>
				{:else if notice.fromCode}
					<dl>
						<dt>{t('account.notice.howLong')}</dt>
						<dd>{givenWords({ until: notice.until ?? null })}</dd>
					</dl>
				{:else if notice.reason}
					<dl>
						<dt>{t('account.notice.thanks')}</dt>
						<dd>{notice.reason}</dd>
						<dt>{t('account.notice.howLong')}</dt>
						<dd>{givenWords({ until: notice.until ?? null })}</dd>
					</dl>
					{#if notice.group}<p class="muted">{t('account.notice.give-proGroupHow')}</p>{/if}
				{/if}
			{/if}
		</div>
	{/if}
	{#snippet actions()}
		{#if notice && 'trial' in notice}
			<Button
				variant="quiet"
				onclick={() => {
					setOpen(false);
					void goto(resolve('/account'));
				}}>{t('plans.trial.seePlan')}</Button
			>
		{:else if notice && 'event' in notice && (notice.added ?? notice.edited)}
			{@const id = (notice.added ?? notice.edited)!}
			<Button
				variant="quiet"
				onclick={() => {
					setOpen(false);
					void goto(resolve('/events/[id]', { id }));
				}}>{t('account.notice.eventSee')}</Button
			>
		{:else}
			<Button variant="quiet" icon="reply" href={`mailto:${BRAND.supportEmail}`}>
				{t('account.notice.again')}
			</Button>
		{/if}
		<Button icon="check" onclick={() => setOpen(false)}>{t('account.notice.ok')}</Button>
	{/snippet}
</Dialog>

<style>
	.notice {
		display: grid;
		gap: var(--space-3);
	}
	p,
	dl,
	dd {
		margin: 0;
	}
	dl {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: var(--space-1) var(--space-3);
	}
	dt,
	.muted {
		color: var(--on-surface-muted);
	}
	dd {
		overflow-wrap: anywhere;
	}
</style>
