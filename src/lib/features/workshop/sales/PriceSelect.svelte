<script lang="ts">
	import { ITEM_PRICES } from '#lib/core/payments/sales.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { priceText } from './sales-text.ts';

	/** What an item costs once: free, or one of the prices on offer. */
	interface Props {
		/** In cents; null when free. */
		price: number | null;
		disabled?: boolean;
	}
	let { price = $bindable(), disabled = false }: Props = $props();

	const options = [
		{ value: '', label: priceText(undefined) },
		...ITEM_PRICES.map((cents) => ({ value: String(cents), label: priceText(cents) }))
	];
</script>

<Select
	label={t('sales.price')}
	value={price === null ? '' : String(price)}
	{options}
	{disabled}
	onChange={(value) => (price = value === '' ? null : Number(value))}
/>
