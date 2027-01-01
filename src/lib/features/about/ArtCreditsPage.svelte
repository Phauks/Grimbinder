<script lang="ts">
	import { FONT_IDS } from '#lib/core/data/fonts.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import CreditRows from './CreditRows.svelte';
	import CreditsSubPage from './CreditsSubPage.svelte';
	import FontCredits from './FontCredits.svelte';
</script>

<CreditsSubPage>
	<CreditRows
		rows={[
			{
				icon: 'yourCharacter',
				name: t('shell.iconCredit'),
				line: t('shell.iconCredit.by'),
				href: 'https://github.com/googlefonts/noto-emoji'
			},
			{
				icon: 'icons',
				name: t('shell.uiIconCredit'),
				line: t('shell.uiIconCredit.by'),
				href: 'https://phosphoricons.com'
			},
			{
				icon: 'flag',
				name: t('shell.flagCredit'),
				line: t('shell.flagCredit.by'),
				href: 'https://github.com/lipis/flag-icons'
			},
			{
				icon: 'photo',
				name: t('shell.tuxCredit'),
				line: t('shell.tuxCredit.by'),
				href: 'https://github.com/garrett/Tux'
			},
			{
				icon: 'photo',
				name: t('shell.townCredit'),
				line: t('shell.townCredit.by'),
				href: 'https://www.loc.gov/item/96511984/'
			},
			{
				icon: 'photo',
				name: t('shell.moreTownsCredit'),
				line: t('shell.moreTownsCredit.by'),
				href: 'https://www.cartermuseum.org/artists/charles-conrad-kuchel'
			},
			{
				icon: 'photo',
				name: t('shell.androidCredit'),
				line: t('shell.androidCredit.by'),
				href: 'https://developer.android.com/distribute/marketing-tools/brand-guidelines'
			},
			{
				icon: 'openBrowser',
				name: t('shell.browserCredit'),
				line: t('shell.browserCredit.by'),
				href: 'https://github.com/alrra/browser-logos'
			}
		]}
	/>
	<PageSection
		title={t('shell.fontCredits')}
		collapsible
		storageKey="credits-fonts"
		count={FONT_IDS.length}
	>
		<FontCredits />
	</PageSection>
</CreditsSubPage>
