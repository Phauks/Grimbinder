<script lang="ts">
	import { ADULT_AGE } from '#lib/core/ages.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import { account } from './account.svelte.ts';
	import { saveAdult } from './adult-check.svelte.ts';
	import { deviceAge } from './device-age.svelte.ts';

	/**
	 * This person's answer to "Are you 18 or over?", to give or take back before anything asks: in
	 * Account, on the Age requirements page (Trevor picked A, 2026-12-22) and in their Profile
	 * (Trevor, 2026-12-25: "Age should be settable under profile?"). Without an account it is
	 * this device's.
	 */
	interface Props {
		/** Among what others see in the Profile, so it says that they never see this. */
		onProfile?: boolean;
		/** Where the heading over it says the age already. */
		label?: string;
	}
	let { onProfile = false, label = t('account.adult.row', { age: ADULT_AGE }) }: Props = $props();
	const adult = $derived(account.user ? account.user.adult : deviceAge.atLeast(ADULT_AGE));
	const at = $derived(account.user ? account.user.adultAt : deviceAge.at);
	const date = (at: number) =>
		new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
	const answer = $derived(
		adult && at ? t('account.adult.said', { date: date(at) }) : t('account.adult.notSaid')
	);
	let busy = $state(false);
	let asking = $state(false);

	async function save(adult: boolean): Promise<void> {
		busy = true;
		await saveAdult(adult);
		busy = false;
	}
</script>

<SettingRow
	{label}
	description={onProfile ? t('account.adult.onProfile', { answer }) : answer}
	descriptionTestid="account-adult"
>
	{#snippet control()}
		{#if adult}
			<IconButton
				icon="edit"
				label={t('account.adult.takeBackTitle')}
				onclick={() => (asking = true)}
				disabled={busy}
			/>
		{:else}
			<Button onclick={() => save(true)} disabled={busy || account.status === 'checking'}
				>{t('account.adult.confirm', { age: ADULT_AGE })}</Button
			>
		{/if}
	{/snippet}
</SettingRow>
<ConfirmDialog
	bind:open={asking}
	title={t('account.adult.takeBackTitle')}
	onConfirm={() => save(false)}
>
	<p>{t('account.adult.takeBackText', { age: ADULT_AGE })}</p>
</ConfirmDialog>
