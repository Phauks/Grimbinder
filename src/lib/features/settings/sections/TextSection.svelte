<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import SettingHeading from '#lib/ui/settings/SettingHeading.svelte';
	import FontPreview from './FontPreview.svelte';
	import { TEXT_FONT_ROLES } from './font-roles.ts';
	import RulesTermsSection from './RulesTermsSection.svelte';
	import ReadingRows from './ReadingRows.svelte';
	import PinchZoomRow from './PinchZoomRow.svelte';
</script>

<!-- Text (Trevor, 2026-10-18: split from Theme): one font for everything with size and spacing
     (Trevor, 2026-12-22), alignment, the rules-term underline, then a font for each part on
     its preview line. Character names and Reminder tokens fonts are in
     Tokens, beside their previews (Trevor, 2026-10-18). -->
<ReadingRows />
<!-- It zooms every screen, so it stays here as the board's settings move into the game pane
     (Trevor, 2026-11-18). -->
<PinchZoomRow />
<!-- Two states, so a switch (Trevor, 2026-11-06): on spreads paragraphs to both edges. -->
<SettingToggle
	label={t('settings.textAlign')}
	description={t('settings.textAlignHelp')}
	checked={preferences.current.textAlign === 'justify'}
	onChange={(on) => preferences.update({ textAlign: on ? 'justify' : 'left' })}
/>
<RulesTermsSection />
<SettingHeading title={t('settings.fontEach')} />
<FontPreview roles={TEXT_FONT_ROLES} />
