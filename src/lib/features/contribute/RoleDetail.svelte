<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CheckList from '#lib/ui/layout/CheckList.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { roleDoes, roleLine, roleName, roleNeeds, type Role } from './roles.ts';

	/** One role: what it does, what it takes, and Apply. In a sheet, `titled` is off. */
	let {
		role,
		titled = true,
		onApply
	}: { role: Role; titled?: boolean; onApply: () => void } = $props();
</script>

<div class="detail" data-testid="role-detail">
	{#if titled}<h2>{roleName(role)}</h2>{/if}
	<p>{roleLine(role)}</p>
	<h3>{t('contribute.does')}</h3>
	<CheckList items={roleDoes(role)} />
	<h3>{t('contribute.needs')}</h3>
	<CheckList items={roleNeeds(role)} />
	<div class="apply">
		<Button variant="accent" onclick={onApply}>{t('contribute.apply')}</Button>
	</div>
</div>

<style>
	.detail {
		display: grid;
		gap: var(--space-3);
	}
	h2,
	h3,
	p {
		margin: 0;
	}
	h2 {
		font-size: 1.5rem;
	}
	h3 {
		margin-top: var(--space-2);
		font-size: 1rem;
	}
	.apply {
		margin-top: var(--space-2);
	}
</style>
