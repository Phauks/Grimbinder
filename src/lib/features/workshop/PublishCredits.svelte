<script lang="ts">
	import type { CreditedAccount } from '#lib/core/workshop/credited-accounts.ts';
	import CreditsDialog from '#lib/features/credits/CreditsDialog.svelte';
	import { peopleOn, type CreditRow } from '#lib/features/credits/credit-rows.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';

	/** Who the item credits, on the Publish dialog, and the window that changes it (plan M210). */
	interface Props {
		rows: readonly CreditRow[];
		disabled: boolean;
		accounts: readonly CreditedAccount[];
		onChange: (rows: CreditRow[], accounts: CreditedAccount[]) => void;
	}
	let { rows, accounts, disabled, onChange }: Props = $props();

	const SHOWN = 3;
	const names = $derived(peopleOn(rows).map(({ name }) => name));
	let open = $state(false);
</script>

<div class="row" data-testid="publish-credits">
	<span class="label">{t('credits.title')}</span>
	<span class="names">
		{#if names.length}
			{names.slice(0, SHOWN).join(', ')}
			{#if names.length > SHOWN}<span class="label"
					>{t('credits.more', { count: names.length - SHOWN })}</span
				>{/if}
		{:else}
			<NoneState inline />
		{/if}
	</span>
	<Button icon="edit" {disabled} aria-label={t('credits.edit')} onclick={() => (open = true)}
		>{t('library.action.edit')}</Button
	>
</div>

{#if open}<CreditsDialog bind:open {rows} {accounts} onConfirm={onChange} />{/if}

<style>
	.row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
	}
	.label {
		color: var(--on-surface-muted);
	}
	.names {
		min-width: 0;
		overflow-wrap: anywhere;
	}
</style>
