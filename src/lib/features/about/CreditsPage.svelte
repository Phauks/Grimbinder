<script lang="ts">
	import { AMBIENCE_MIXES } from '#lib/core/sound/ambience.ts';
	import { BOARD_SOUNDS } from '#lib/core/sound/soundboard.ts';
	import { SUPPORT_OPEN } from '#lib/core/payments/support.ts';
	import { buildInfo } from '#lib/build-info.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import SupporterCredits from '#lib/features/support/SupporterCredits.svelte';
	import SoundCredits from '#lib/features/sound/SoundCredits.svelte';
	import { licenceUrl } from './report-issue.ts';
	import FontCredits from './FontCredits.svelte';
	import LibraryCredits from './LibraryCredits.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import SectionStack from '#lib/ui/layout/SectionStack.svelte';
	import { FONT_IDS } from '#lib/core/data/fonts.ts';
	import { payments } from '#lib/features/plans/payments-client.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import libraries from './libraries/list.json';

	const LIBRARY_COUNT = libraries.website.length + libraries.apps.length;

	/** Admins only, with the Support page, until that opens (plan M196). */
	const supporters = $derived(SUPPORT_OPEN || account.admin);
	let names = $state.raw<readonly string[]>();
	$effect(() => {
		if (!supporters) return;
		// None while the device is offline or payments are off.
		payments.credits().then(
			(found) => (names = found?.names ?? []),
			() => (names = [])
		);
	});
</script>

<!-- Beneath About in the menu's App group, out of About (Trevor, 2026-10-28): the icons' emoji
     set, then the recordings' sources (plan U3). Each credit list folds away from its header,
     remembered on this device (Trevor, 2026-11-05); a new list of credits joins this stack as
     another collapsible section. No affiliation notice or Community Created Content logo
     (Trevor, 2026-12-17: the app is not a Blood on the Clocktower product). -->
<Page title={t('shell.credits')}>
	<!-- Everything credited here ships with the app itself; a Workshop item carries its own
	     credits. The licences travel with the app too, in static/licences/. -->
	<p class="icon-credit">
		{t('shell.codeCredit')}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
		<a href={licenceUrl(buildInfo)} target="_blank" rel="noopener">{t('shell.codeLicence')}</a>
	</p>
	<p class="icon-credit">{t('shell.iconCredit')}</p>
	<p class="icon-credit">{t('shell.uiIconCredit')}</p>
	<p class="icon-credit">{t('shell.tuxCredit')}</p>
	<p class="icon-credit">{t('shell.flagCredit')}</p>
	<p class="icon-credit">{t('shell.noiseCredit')}</p>
	<p class="icon-credit">{t('shell.captionsCredit')}</p>
	<p class="icon-credit">{t('shell.scriptsCredit')}</p>
	<p class="icon-credit">{t('shell.voiceCredit')}</p>
	<!-- The lists come with the names above them, so nothing moves when those arrive. -->
	{#if !supporters || names}
		<SectionStack edge>
			{#if names}<SupporterCredits {names} />{/if}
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
			<PageSection
				title={t('shell.libraryCredits')}
				collapsible
				storageKey="credits-libraries"
				count={LIBRARY_COUNT}
			>
				<LibraryCredits />
			</PageSection>
		</SectionStack>
	{/if}
</Page>

<style>
	.icon-credit {
		margin: 0;
		font-size: 0.85rem;
		color: var(--on-surface-muted);
	}
	.icon-credit a {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap-target);
		color: var(--heading);
	}
</style>
