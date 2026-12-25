<script lang="ts">
	import { AMBIENCE_MIXES } from '#lib/core/sound/ambience.ts';
	import { BOARD_SOUNDS } from '#lib/core/sound/soundboard.ts';
	import SoundCredits from '#lib/features/sound/SoundCredits.svelte';
	import FontCredits from './FontCredits.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import SectionStack from '#lib/ui/layout/SectionStack.svelte';
	import { FONT_IDS } from '#lib/core/data/fonts.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
</script>

<!-- Beneath About in the menu's App group, out of About (Trevor, 2026-10-28): the icons' emoji
     set, then the recordings' sources (plan U3). Each credit list folds away from its header,
     remembered on this device (Trevor, 2026-11-05); a new list of credits joins this stack as
     another collapsible section. No affiliation notice or Community Created Content logo
     (Trevor, 2026-12-17: the app is not a Blood on the Clocktower product). -->
<Page title={t('shell.credits')}>
	<!-- Everything credited here ships with the app itself; a Workshop item carries its own
	     credits. The licences travel with the app too, in static/licences/. -->
	<p class="icon-credit">{t('shell.iconCredit')}</p>
	<p class="icon-credit">{t('shell.uiIconCredit')}</p>
	<p class="icon-credit">{t('shell.flagCredit')}</p>
	<p class="icon-credit">{t('shell.noiseCredit')}</p>
	<p class="icon-credit">{t('shell.captionsCredit')}</p>
	<p class="icon-credit">{t('shell.voiceCredit')}</p>
	<SectionStack edge>
		<PageSection
			title={t('shell.soundCredits')}
			collapsible
			storageKey="credits-sound"
			count={AMBIENCE_MIXES.length + BOARD_SOUNDS.length}
		>
			<SoundCredits />
		</PageSection>
		<PageSection
			title={t('shell.fontCredits')}
			collapsible
			storageKey="credits-fonts"
			count={FONT_IDS.length}
		>
			<FontCredits />
		</PageSection>
	</SectionStack>
</Page>

<style>
	.icon-credit {
		margin: 0;
		font-size: 0.85rem;
		color: var(--on-surface-muted);
	}
</style>
