<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import type { SecondStep } from '#lib/core/protocol/account/account-protocol.ts';
	import { secondStep } from './identity.svelte.ts';

	/** An admin's second step in Account: to set up, to enter on this device, or to replace. */
	let { step }: { step: SecondStep } = $props();
	const words = $derived(
		{
			'set-up': t('account.step.notSetUp'),
			enter: t('account.step.notEntered'),
			done: t('account.step.on')
		}[step]
	);
</script>

<SettingRow
	label={t('account.step.title')}
	description={words}
	descriptionTestid="account-second-step"
>
	{#snippet control()}
		{#if step === 'done'}
			<IconButton
				icon="edit"
				label={t('account.step.replace')}
				onclick={() => void secondStep.ask()}
			/>
		{:else}
			<Button onclick={() => void secondStep.ask()}
				>{t(step === 'set-up' ? 'account.step.setUp' : 'account.step.enter')}</Button
			>
		{/if}
	{/snippet}
</SettingRow>
