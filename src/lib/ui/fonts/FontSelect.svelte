<script lang="ts">
	import { onMount } from 'svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { FONT_IDS, type FontId } from '#lib/core/data/fonts.ts';
	import {
		FONT_ROLE_INFO,
		FONTS,
		fontsFor,
		fontStack,
		loadFont,
		type FontRole
	} from './catalogue.ts';

	/**
	 * A drop-down of fonts, each drawn in itself. Its first option is no font of one's own:
	 * what shows then is `inherited`, whose name the closed control gives.
	 */
	interface Props {
		label: string;
		/** Id of a visible label elsewhere; then no label is rendered. */
		labelledBy?: string;
		/** Offers the fonts that suit this role, at the weight it uses. */
		role: FontRole;
		/** The chosen font; undefined when there is none. */
		value: FontId | undefined;
		/** The first option, such as "Theme's font". */
		none: string;
		/** The font that shows with nothing chosen; undefined when there isn't just one. */
		inherited?: FontId;
		/** Several fonts are chosen: this names them, until one is picked for all. */
		mixed?: string;
		onChange: (font: FontId | undefined) => void;
	}

	let { label, labelledBy, role, value, none, inherited, mixed, onChange }: Props = $props();

	const NONE = 'none';
	const MIXED = 'mixed';
	type Choice = FontId | typeof NONE | typeof MIXED;

	// The list draws every offered font; elsewhere only the chosen ones are fetched.
	onMount(() => FONT_IDS.forEach(loadFont));

	const options = $derived([
		...(mixed ? [{ value: MIXED as Choice, label: mixed, disabled: true }] : []),
		{
			value: NONE as Choice,
			label: none,
			description: inherited && FONTS[inherited].family
		},
		...fontsFor(role).map((font) => ({
			value: font.id as Choice,
			label: font.family,
			description: font.note
		}))
	]);
	const fontOf = (choice: Choice): FontId | undefined =>
		choice === MIXED ? undefined : choice === NONE ? inherited : choice;
	const weight = (font: FontId) =>
		FONT_ROLE_INFO[role].length === 'short' ? FONTS[font].displayWeight : 400;
	const pick = (choice: Choice) => {
		if (choice !== MIXED) onChange(choice === NONE ? undefined : choice);
	};
</script>

<Select {label} {labelledBy} value={mixed ? MIXED : (value ?? NONE)} {options} onChange={pick}>
	{#snippet item(option)}
		{@const font = fontOf(option.value)}
		<span
			class="name"
			style:font-family={font && fontStack(font)}
			style:font-weight={font && weight(font)}>{option.label}</span
		>
		{#if option.description}<small>{option.description}</small>{/if}
	{/snippet}
	{#snippet selected(option)}
		{@const font = fontOf(option.value)}
		<span style:font-family={font && fontStack(font)} style:font-weight={font && weight(font)}
			>{font ? FONTS[font].family : option.label}</span
		>
	{/snippet}
</Select>

<style>
	.name {
		font-size: 1.05rem;
		line-height: 1.3;
	}
</style>
