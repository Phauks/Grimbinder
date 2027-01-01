<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import type { OpenGiftLook } from '#lib/core/payments/payments-api.ts';
	import { FILE_ROOM } from '#lib/core/payments/plans.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import GiftPanel from '#lib/features/codes/GiftPanel.svelte';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { formatBytes } from '#lib/i18n/bytes.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { payments } from './payments-client.ts';
	import { giftLength } from './plan-names.ts';

	/**
	 * Where the link of a gift opens (plan M230). Its secret is after the `#`, so it stays through
	 * signing in, and the gift starts only when the person presses the button.
	 */
	let secret = '';
	let look = $state.raw<OpenGiftLook>();
	let failed = $state(false);
	let busy = $state(false);

	const signedIn = $derived(account.status === 'signed-in');

	async function doing(wrong: string, work: () => Promise<void>): Promise<boolean> {
		if (busy) return false;
		busy = true;
		try {
			await work();
			return true;
		} catch (e) {
			toast(wrong, errorMessage(e));
			return false;
		} finally {
			busy = false;
		}
	}

	const read = async () => {
		look = (secret ? await payments.openGift(secret) : undefined) ?? { state: 'unknown' };
	};
	async function openLink(): Promise<void> {
		secret = location.hash.slice(1);
		look = undefined;
		failed = false;
		failed = !(await doing(t('plans.open.lookFailed'), async () => {
			await account.checked();
			await read();
		}));
	}
	const start = () =>
		doing(t('plans.open.failed'), async () => {
			if (!signedIn) {
				// Back from signing in, it may be their own gift; they press the button again.
				if (await ensureSignedIn(t('plans.open.signInReason'))) await read();
				return;
			}
			look = await payments.useGift(secret);
			void account.refresh();
		});
	onMount(openLink);
</script>

<svelte:window onhashchange={openLink} />

<Page>
	<div class="gift">
		{#if look && 'months' in look}
			{@const { state, from, months } = look}
			<GiftPanel
				heading={t('plans.open.heading', { name: from || t('plans.gifts.unnamed') })}
				message={'message' in look && look.message ? `“${look.message}”` : ''}
				lines={[
					{ icon: 'gift', text: t('plans.open.what', { length: giftLength(months) }) },
					{ icon: 'camera', text: t('plans.open.video') },
					{ icon: 'data', text: t('plans.open.files', { size: formatBytes(FILE_ROOM.pro) }) }
				]}
			/>
			{#if state === 'open'}
				<Button variant="accent" onclick={start} disabled={busy}
					>{t(signedIn ? 'plans.open.start' : 'plans.open.signIn')}</Button
				>
				<p>
					{t('plans.open.seen', { name: from || t('plans.gifts.unnamed') })}
					{t('plans.open.small')}
				</p>
			{:else}
				<Button href={resolve('/account')}>{t('plans.open.account')}</Button>
				<p role="status">
					{#if state === 'yours'}{t('plans.open.yours')}
					{:else if 'until' in look && look.until}{t('plans.open.until', {
							date: intl.date(look.until, { day: 'numeric', month: 'long', year: 'numeric' })
						})}
					{:else}{t('plans.open.waits')}{/if}
				</p>
			{/if}
		{:else if look}
			<p role="status">
				{t(look.state === 'used' ? 'plans.open.used' : 'plans.open.unknown')}
			</p>
		{:else if failed}
			<Button onclick={openLink}>{t('codes.again')}</Button>
		{:else}
			<p role="status">{t('account.loading')}</p>
		{/if}
	</div>
</Page>

<style>
	.gift {
		display: grid;
		gap: var(--space-4);
		width: 100%;
		max-width: 34rem;
		margin-inline: auto;
		padding-block: var(--space-4);
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
		text-align: center;
	}
</style>
