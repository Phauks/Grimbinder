<script lang="ts">
	import { PIECE_COLOURS } from '#lib/core/open-table/piece-colours.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ColourSwatches from '#lib/ui/primitives/ColourSwatches.svelte';

	/** The colour of a piece: one of ours, or any from the device's own picker. */
	interface Props {
		value: string | undefined;
		/** With none, when `clearable`: the chosen colour was pressed again. */
		onChange: (colour: string | undefined) => void;
		clearable?: boolean;
		disabled?: boolean;
	}
	let { value, onChange, clearable = false, disabled }: Props = $props();
</script>

<ColourSwatches
	label={t('open-table.colour')}
	customLabel={t('open-table.colour.any')}
	options={PIECE_COLOURS.map(({ id, colour }) => ({
		value: colour,
		label: t(`open-table.colour.${id}`),
		colour
	}))}
	{value}
	onChange={(picked) => onChange(picked?.toLowerCase())}
	{clearable}
	{disabled}
/>
