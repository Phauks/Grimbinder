<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import {
		ICON_SETS,
		ICON_SLOTS,
		iconSlots,
		withWeight,
		type IconSetId,
		type IconSlot
	} from '#lib/ui/icons/catalogue.ts';
	import IconGlyph from '#lib/ui/icons/IconGlyph.svelte';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { resolveIconBase, resolveIconSet } from '#lib/ui/preferences.ts';
	import SettingChoice from '#lib/ui/settings/SettingChoice.svelte';
	import SettingSlider from '#lib/ui/settings/SettingSlider.svelte';
	import { DEFAULT_PREFERENCES, ICON_SCALE } from '#lib/ui/preferences.ts';
	import { intl } from '#lib/i18n/locale.svelte.ts';
	import type { GameFeatures } from '#lib/core/data/ruleset/features.ts';
	import { BOARD_MARKS, marksOf } from './board-marks.ts';
	import CharacterArtSetting from '#lib/features/art/CharacterArtSetting.svelte';

	interface Props {
		/**
		 * The marks a game with these features draws (the game pane's Theme); left out, every icon
		 * that is no mark (Settings > Icons). Each icon is chosen in one place.
		 */
		marksFor?: GameFeatures;
	}

	let { marksFor }: Props = $props();
	const theme = $derived(preferences.theme);
	const setId = $derived(resolveIconSet(preferences.current, theme));
	const weight = $derived(ICON_SETS.find((set) => set.id === setId)?.weight ?? 'regular');
	const marks = $derived(marksFor && marksOf(marksFor));
	const choosable = $derived(
		iconSlots.filter(
			(slot) =>
				ICON_SLOTS[slot].choices.length > 1 &&
				(marks ? marks.includes(slot) : !BOARD_MARKS.includes(slot))
		)
	);
	/** Two icons to show a style by, that any game may have. */
	const SAMPLES = ['ph:users', 'ph:chat-text'] as const;

	function chooseSet(id: IconSetId) {
		preferences.update({ iconSet: id === theme.iconSet ? null : id });
	}

	function chooseIcon(slot: IconSlot, id: string) {
		const overrides = { ...preferences.current.iconOverrides, [slot]: id };
		if (id === (theme.icons[slot] ?? ICON_SLOTS[slot].choices[0])) delete overrides[slot];
		preferences.update({ iconOverrides: overrides });
	}
</script>

<!-- Character pictures first: the icons people notice most (art packs, Trevor 2026-12-17). -->
{#if !marksFor}<CharacterArtSetting />{/if}

<!-- Next to the icon style and choices it scales (Trevor, 2026-10-17). -->
{#if !marksFor}<SettingSlider
		label={t('settings.iconSize')}
		description={t('settings.iconSizeHelp')}
		value={preferences.current.iconScale}
		defaultValue={DEFAULT_PREFERENCES.iconScale}
		{...ICON_SCALE}
		format={(scale) => intl.number(scale, { style: 'percent' })}
		onChange={(iconScale) => preferences.update({ iconScale })}
	/>{/if}

<SettingChoice
	label={t('settings.iconStyle')}
	value={setId}
	defaultValue={resolveIconSet({ ...preferences.current, iconSet: null }, theme)}
	options={ICON_SETS.map((set) => ({ value: set.id, label: set.label }))}
	onChange={chooseSet}
>
	{#snippet item(option)}
		{@const set = ICON_SETS.find((s) => s.id === option.value) ?? ICON_SETS[0]}
		<span class="weight">
			{#each SAMPLES as id (id)}<IconGlyph id={withWeight(id, set.weight)} set={set.id} />{/each}
			{option.label}
		</span>
	{/snippet}
</SettingChoice>

{#each choosable as slot (slot)}
	<SettingChoice
		label={ICON_SLOTS[slot].label}
		layout="row"
		value={resolveIconBase(slot, preferences.current, theme)}
		defaultValue={resolveIconBase(slot, { ...preferences.current, iconOverrides: {} }, theme)}
		options={ICON_SLOTS[slot].choices.map((id) => ({ value: id, label: id }))}
		onChange={(id) => chooseIcon(slot, id)}
	>
		{#snippet item(option)}
			<IconGlyph
				id={withWeight(option.value, weight)}
				set={setId}
				label={option.value.replace('ph:', '').replaceAll('-', ' ')}
			/>
		{/snippet}
	</SettingChoice>
{/each}

<style>
	.weight {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
</style>
