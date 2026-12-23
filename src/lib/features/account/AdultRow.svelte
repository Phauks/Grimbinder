<script lang="ts">
	import { ADULT_AGE } from '#lib/core/ages.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import type { AccountUser } from './account-protocol.ts';
	import { saveAdult } from './adult-check.svelte.ts';

	/**
	 * The account's answer to "Are you 18 or over?", to give or take back: in Account and on the
	 * Age requirements page (Trevor picked A, 2026-12-22).
	 */
	interface Props {
		user: AccountUser;
	}
	let { user }: Props = $props();
	let busy = $state(false);
	let asking = $state(false);

	async function save(adult: boolean): Promise<void> {
		busy = true;
		await saveAdult(adult);
		busy = false;
	}
	const date = (at: number) =>
		new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
</script>

<SettingRow
	label={t('account.adult.row', { age: ADULT_AGE })}
	description={user.adultAt
		? t('account.adult.said', { date: date(user.adultAt) })
		: t('account.adult.notSaid')}
	descriptionTestid="account-adult"
>
	{#snippet control()}
		{#if user.adult}
			<IconButton
				icon="edit"
				label={t('account.adult.takeBackTitle')}
				onclick={() => (asking = true)}
				disabled={busy}
			/>
		{:else}
			<Button onclick={() => save(true)} disabled={busy}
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
