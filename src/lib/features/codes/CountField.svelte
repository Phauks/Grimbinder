<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import TextField from '#lib/ui/primitives/TextField.svelte';

	/** Any whole number up to `max`, typed; empty for no limit where there may be none. */
	interface Props {
		label: string;
		/** Null for no limit. */
		value: number | null;
		onChange: (value: number | null) => void;
		max?: number;
		/** Empty isn't "No limit" here: a number has to be typed. */
		needed?: boolean;
		disabled?: boolean;
	}
	let {
		label,
		value,
		onChange,
		max = 1_000_000,
		needed = false,
		disabled = false
	}: Props = $props();
</script>

<TextField
	{label}
	value={value ? String(value) : ''}
	inputmode="numeric"
	filter={(text) => text.replace(/\D/g, '')}
	maxlength={String(max).length}
	placeholder={needed ? undefined : t('codes.noLimit')}
	oninput={(text) => onChange(Number(text) > 0 ? Math.min(Number(text), max) : null)}
	{disabled}
	plain
/>
