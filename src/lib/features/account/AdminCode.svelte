<script lang="ts">
	import { CODE_LENGTH } from '#lib/core/protocol/account/account-protocol.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CodeField from '#lib/ui/primitives/CodeField.svelte';

	/** The code an admin types before an act that can't be taken back (admin-code.svelte.ts). */
	let { value = $bindable('') }: { value?: string } = $props();
	const id = $props.id();
</script>

<div class="code">
	<label for="{id}-code">{t('act.code')}</label>
	<CodeField
		id="{id}-code"
		bind:value
		length={CODE_LENGTH}
		group={3}
		oneTimeCode
		clearLabel={t('account.signIn.clearCode')}
	/>
</div>

<style>
	.code {
		display: grid;
		gap: var(--space-2);
		justify-items: start;
	}
	label {
		color: var(--on-surface-muted);
	}
</style>
