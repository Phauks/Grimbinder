<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import type { SearchKind } from './search-kind.ts';
	import { kindOptions } from './workshop-options.ts';
	import { kindIcon } from './workshop-text.ts';

	/**
	 * The Kind drop-down of Search and Charts, each kind with its icon (Trevor, 2026-12-24:
	 * "Add icons in kind drop-down in charts").
	 */
	interface Props {
		value: SearchKind;
		onChange: (kind: SearchKind) => void;
	}

	let { value, onChange }: Props = $props();
</script>

{#snippet kind(option: { value: SearchKind; label: string })}
	<span class="kind">
		<Icon name={option.value === 'all' ? 'categories' : kindIcon(option.value)} />
		{option.label}
	</span>
{/snippet}

<Select
	label={t('workshop.filter.kind')}
	hideLabel
	{value}
	options={kindOptions()}
	{onChange}
	item={kind}
	selected={kind}
	listFitsTrigger={false}
	testid="search-kind"
/>

<style>
	.kind {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
	}
</style>
