<script lang="ts">
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import type { FontId } from '#lib/core/data/fonts.ts';
	import { FONT_ROLES } from '#lib/ui/fonts/catalogue.ts';
	import { madeFonts } from '#lib/ui/fonts/made-fonts.svelte.ts';
	import FontSelect from '#lib/ui/fonts/FontSelect.svelte';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import {
		DEFAULT_PREFERENCES,
		LETTER_SPACING,
		LINE_SPACING,
		READING_SPEED,
		resolveFonts
	} from '#lib/ui/preferences.ts';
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
	/** What shows with nothing picked: the creator's fonts on a script that has them. */
	const inherited = $derived(
		resolveFonts({ ...preferences.current, fonts: {} }, preferences.theme, madeFonts.current)
	);
	const made = $derived(!!madeFonts.current && preferences.current.creatorFonts);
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
			none={t(made ? 'settings.fontScript' : 'settings.fontTheme')}
			inherited={only(Object.values(inherited))}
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
<!-- A font picked above always wins; off, a script's own fonts never show (Trevor, 2026-12-22). -->
<SettingToggle
	label={t('settings.creatorFonts')}
	description={t('settings.creatorFontsHelp')}
	checked={preferences.current.creatorFonts}
	onChange={(creatorFonts) => preferences.update({ creatorFonts })}
/>
<!-- Trevor's pick, 2026-12-23: the button on cards shows only once this is on. -->
<SettingToggle
	label={t('settings.readAloud')}
	description={t('settings.readAloudHelp')}
	checked={preferences.current.readAloud}
	onChange={(readAloud) => preferences.update({ readAloud })}
/>
<SettingSlider
	label={t('settings.readingSpeed')}
	value={preferences.current.readingSpeed}
	defaultValue={DEFAULT_PREFERENCES.readingSpeed}
	{...READING_SPEED}
	format={percent}
	disabled={!preferences.current.readAloud}
	onChange={(readingSpeed) => preferences.update({ readingSpeed })}
/>
<SettingToggle
	label={t('settings.keepMessages')}
	description={t('settings.keepMessagesHelp')}
	checked={preferences.current.keepMessages}
	onChange={(keepMessages) => preferences.update({ keepMessages })}
/>
<SettingToggle
	label={t('settings.tapToSee')}
	description={t('settings.tapToSeeHelp')}
	checked={preferences.current.tapToSee}
	onChange={(tapToSee) => preferences.update({ tapToSee })}
/>
