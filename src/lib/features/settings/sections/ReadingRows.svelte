<script lang="ts">
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import { FONT_ROLES, type FontId } from '#lib/ui/fonts/catalogue.ts';
	import FontSelect from '#lib/ui/fonts/FontSelect.svelte';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { DEFAULT_PREFERENCES, LETTER_SPACING, LINE_SPACING } from '#lib/ui/preferences.ts';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import SettingSlider from '#lib/ui/settings/SettingSlider.svelte';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import TextSizeRows from './TextSizeRows.svelte';

	/**
	 * How this person reads (Trevor, 2026-12-22: more font settings for players): one font for
	 * the whole app, then its size, spacing and weight. In Settings > Text, and first in the
	 * game's Theme, where a player in a game reaches it.
	 */

	const chosen = $derived(preferences.current.fonts);
	const themeFonts = $derived(preferences.theme.fonts);
	/** One font when every part has it, else undefined. */
	const only = (fonts: (FontId | undefined)[]) =>
		fonts.every((font) => font === fonts[0]) ? fonts[0] : undefined;
	const value = $derived(only(FONT_ROLES.map((role) => chosen[role])));
	const mixed = $derived(value === undefined && Object.keys(chosen).length > 0);
	const setAll = (font: FontId | undefined) =>
		preferences.update({
			fonts: font ? Object.fromEntries(FONT_ROLES.map((role) => [role, font])) : {}
		});
	const percent = (share: number) => intl.number(share, { style: 'percent' });
</script>

<SettingRow label={t('settings.font')} layout="inline-wide">
	{#snippet control(labelId)}
		<!-- Body text's fonts: one that only suits titles can't set everything. -->
		<FontSelect
			label={t('settings.font')}
			labelledBy={labelId}
			role="body"
			{value}
			none={t('settings.fontTheme')}
			inherited={only(Object.values(themeFonts))}
			mixed={mixed ? t('settings.fontMixed') : undefined}
			onChange={setAll}
		/>
	{/snippet}
</SettingRow>
<TextSizeRows />
<SettingSlider
	label={t('settings.letterSpacing')}
	value={preferences.current.letterSpacing}
	defaultValue={DEFAULT_PREFERENCES.letterSpacing}
	{...LETTER_SPACING}
	format={(em) => (em ? `+${percent(em)}` : t('settings.letterSpacingNormal'))}
	onChange={(letterSpacing) => preferences.update({ letterSpacing })}
/>
<SettingSlider
	label={t('settings.lineSpacing')}
	value={preferences.current.lineSpacing}
	defaultValue={DEFAULT_PREFERENCES.lineSpacing}
	{...LINE_SPACING}
	format={percent}
	onChange={(lineSpacing) => preferences.update({ lineSpacing })}
/>
<SettingToggle
	label={t('settings.boldText')}
	checked={preferences.current.boldText}
	onChange={(boldText) => preferences.update({ boldText })}
/>
