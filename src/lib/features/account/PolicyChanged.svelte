<script lang="ts">
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { accountApi } from './account-api.ts';
	import { account } from './account.svelte.ts';
	import { deviceAccounts } from './device-accounts.ts';
	import PolicyQuestion from './PolicyQuestion.svelte';

	/**
	 * The Terms or privacy policy changed since this account accepted them, and it is still signed
	 * in (Trevor, 2026-12-27: "Yes, when they next open the app"). Saying no signs out and keeps
	 * the account. The root layout says when it may show (policy-due.ts).
	 */
	interface Props {
		open?: boolean;
	}
	let { open = $bindable(false) }: Props = $props();

	/** Closed while the answer is on its way; without one, it asks again. */
	let answering = $state(false);

	async function answer(send: () => Promise<void>): Promise<void> {
		answering = true;
		try {
			await send();
		} catch (e) {
			toast(t('account.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			answering = false;
		}
	}
	const accept = () =>
		answer(async () => {
			const due = account.user?.policyDue;
			if (due) account.updated(await accountApi.acceptPolicy(due));
		});
	const decline = () =>
		answer(async () => {
			await deviceAccounts.signOut();
			toast(t('account.signedOut'));
		});
</script>

<PolicyQuestion
	bind:open={() => open && !answering, () => {}}
	asked="changed"
	mustAnswer
	onConfirm={accept}
	onCancel={decline}
>
	{#snippet more()}
		<!-- No need to accept anything to take your data or go: that page never asks. -->
		<p><a href={resolve('/account')}>{t('account.privacy.yours')}</a></p>
	{/snippet}
</PolicyQuestion>
