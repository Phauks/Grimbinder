<script lang="ts">
	import { buildInfo } from '#lib/build-info.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import CreditRows from './CreditRows.svelte';
	import CreditsSubPage from './CreditsSubPage.svelte';
	import LibraryCredits from './LibraryCredits.svelte';
	import libraries from './libraries/list.json';
	import { licenceUrl } from './report-issue.ts';

	const LIBRARY_COUNT = libraries.website.length + libraries.apps.length;
</script>

<CreditsSubPage title={t('shell.creditsCode')}>
	<CreditRows
		rows={[
			{
				icon: 'conduct',
				name: t('shell.codeCredit'),
				line: t('shell.codeCredit.by'),
				href: licenceUrl(buildInfo) as `https://${string}`
			},
			{
				icon: 'library',
				name: t('shell.scriptsCredit'),
				line: t('shell.scriptsCredit.by'),
				href: 'https://github.com/fengari-lua/fengari'
			},
			{
				icon: 'motion',
				name: t('shell.movingCredit'),
				line: t('shell.movingCredit.by'),
				href: 'https://github.com/stegu/webgl-noise'
			}
		]}
	/>
	<PageSection
		title={t('shell.libraryCredits')}
		collapsible
		storageKey="credits-libraries"
		count={LIBRARY_COUNT}
	>
		<LibraryCredits />
	</PageSection>
</CreditsSubPage>
