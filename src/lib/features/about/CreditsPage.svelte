<script lang="ts">
	import { resolve } from '$app/paths';
	import type { CreditsShown } from '#lib/core/payments/payments-api.ts';
	import { SUPPORT_OPEN } from '#lib/core/payments/support.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { payments } from '#lib/features/plans/payments-client.ts';
	import ProGallery from '#lib/features/support/ProGallery.svelte';
	import SupporterCredits from '#lib/features/support/SupporterCredits.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import Page from '#lib/ui/layout/Page.svelte';

	/** Admins only, with the Support page, until that opens (plan M196). */
	const supporters = $derived(SUPPORT_OPEN || account.admin);
	let shown = $state.raw<CreditsShown>();
	$effect(() => {
		if (!supporters) return;
		// None while the device is offline or payments are off.
		const none = { supporters: [], pro: [] };
		payments.credits().then(
			(found) => (shown = found ?? none),
			() => (shown = none)
		);
	});

	const pages = [
		{
			icon: 'yourCharacter',
			name: 'shell.creditsArt',
			line: 'shell.creditsArt.line',
			href: resolve('/credits/pictures-and-fonts')
		},
		{
			icon: 'mic',
			name: 'shell.creditsVoice',
			line: 'shell.creditsVoice.line',
			href: resolve('/credits/voice-and-video')
		},
		{
			icon: 'library',
			name: 'shell.creditsCode',
			line: 'shell.creditsCode.line',
			href: resolve('/credits/code')
		}
	] as const;
</script>

<!-- Beneath About in the menu's App group, out of About (Trevor, 2026-10-28). Supporters first,
     then a page each for the rest of what ships with the app (Trevor, 2026-12-28: "Supporters as
     a main page, and sub-pages to access those other items?"). A Workshop item carries its own
     credits, and the licences travel with the app too, in static/licences/. No affiliation
     notice or Community Created Content logo (Trevor, 2026-12-17: the app is not a Blood on the
     Clocktower product). -->
<Page>
	<p class="maker">{t('about.madeBy')}</p>
	<!-- The pages come with the names above them, so nothing moves when those arrive. -->
	{#if !supporters || shown}
		{#if shown}
			<SupporterCredits supporters={shown.supporters} />
			<ProGallery pictures={shown.pro} />
		{/if}
		<ul>
			{#each pages as page (page.href)}
				<ItemRow icon={page.icon} name={t(page.name)} line={t(page.line)} href={page.href} wrap>
					{#snippet state()}<Icon name="forward" />{/snippet}
				</ItemRow>
			{/each}
		</ul>
	{/if}
</Page>

<style>
	.maker {
		margin: 0;
		font-size: 1.1rem;
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
		column-gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
