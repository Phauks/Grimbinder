<script lang="ts">
	import { onMount } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { isIos, type InstallRoute } from '#lib/core/install/install-route.ts';
	import { UPLOAD_SHARE, uploadFor } from '#lib/core/sync/call-upload.ts';
	import { megabytes } from './megabytes.ts';
	import { thisBrowser } from '#lib/features/settings/data/keep-data.ts';
	import { installApp } from '#lib/features/settings/install-app.svelte.ts';
	import InstallSteps from '#lib/features/settings/InstallSteps.svelte';
	import { thisPlatform } from '#lib/features/voice/call-media.ts';
	import type { MessageKey } from '#lib/i18n/catalog.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { aboutInstaller, type Installer } from '#lib/ui/installer.ts';
	import { ownApp } from '#lib/ui/own-app.ts';
	import ComparisonTable, {
		SOON,
		type ComparisonGroup,
		type ComparisonRow
	} from '#lib/ui/table/ComparisonTable.svelte';
	import DownloadPicture from './DownloadPicture.svelte';
	import type { Kept, PastVersion } from './kept.ts';
	import OpenIt from './OpenIt.svelte';
	import { newestFiles, readOlder, thisSystem } from './ours.ts';
	import Versions from './Versions.svelte';
	import SupportedSystems from './SupportedSystems.svelte';

	/**
	 * Downloads: the web app and the desktop app side by side, what differs first (Trevor,
	 * 2026-12-26: "we do not properly delineate the difference in features between the PWA and the
	 * installed app"), each with a picture and one button. The newest files and their checksums are
	 * under them, and older versions on a page of their own. The browser's install comes first, as
	 * it has the notifications and room links; our own app (plan M205) is for hosts (Trevor picked
	 * "Browser install first, app for hosts").
	 */
	type Device = 'ios' | 'android' | 'computer';

	const words = (key: MessageKey): string => (t as (key: MessageKey) => string)(key);

	const computer = thisPlatform() === 'desktop';
	const device: Device = computer ? 'computer' : isIos(thisBrowser()) ? 'ios' : 'android';
	const system = thisSystem();
	const inOwn = ownApp();

	/** A phone's table columns are narrower than a button, so there the two stand over the table. */
	const roomy = new MediaQuery('min-width: 40rem', true);

	const OTHERS = [
		{ id: 'ios', name: 'downloads.ios' },
		{ id: 'android', name: 'downloads.android' },
		{ id: 'computer', name: 'downloads.computer' }
	] as const;
	const others = OTHERS.filter((each) => each.id !== device);
	const STEPS: Record<'ios' | 'android', InstallRoute> = {
		ios: 'ios-safari',
		android: 'android-menu'
	};
	/** The other device whose steps are open. */
	let shown = $state<(typeof OTHERS)[number]>(OTHERS[0]);
	let open = $state(false);

	/** The call 1080p's need is given for: a big game with its Storyteller. */
	const PEOPLE = 13;
	const upload = Math.ceil(uploadFor(PEOPLE, 1080) / UPLOAD_SHARE);
	/** Linux's web engine has no calls: the app carries one there, and people join in a browser. */
	const noCalls = system === 'linux' && computer;
	const hd: ComparisonRow = [t('downloads.has.hd'), false, { when: t('downloads.has.hdIf') }];
	/** Not in the desktop app yet (Trevor, 2026-12-26: "Add a star ... as a coming soon feature"). */
	const soon = (key: MessageKey): ComparisonRow => [words(key), true, SOON];
	const same: MessageKey[] = [
		'downloads.has.games',
		...((noCalls ? [] : ['downloads.has.calls']) as MessageKey[]),
		...({
			ios: ['downloads.has.kept', 'downloads.has.noBar'],
			android: ['downloads.has.noBar'],
			computer: ['downloads.has.window']
		}[device] as MessageKey[]),
		...((noCalls ? [] : ['downloads.has.updates']) as MessageKey[])
	];
	const groups: ComparisonGroup[] = [
		{
			title: t('downloads.differs'),
			rows: [
				hd,
				...(noCalls ? [[t('downloads.has.calls'), true, false] as ComparisonRow] : []),
				// A .deb would ask for a password each time (programs/app/src/update.rs).
				...(noCalls ? [[t('downloads.has.updates'), true, false] as ComparisonRow] : []),
				[t('downloads.has.notify'), true, { when: t('downloads.has.notifyIf') }],
				// A Home Screen app on an iPhone leaves links to Safari.
				...(device === 'ios' ? [] : [soon('downloads.has.links')])
			]
		},
		{
			title: t('downloads.same'),
			rows: same.map((key): ComparisonRow => [words(key), true, true])
		}
	];

	const appFiles = newestFiles();
	const forHosts = appFiles[0];
	const zip = system === 'windows' ? appFiles[1] : undefined;

	let past = $state<PastVersion[]>([]);
	let about = $state<Record<string, Installer>>({});
	onMount(() => {
		if (!computer) return;
		void readOlder().then((older) => (past = older ?? []));
		for (const { path } of appFiles) void aboutInstaller(path).then((said) => (about[path] = said));
	});
	/** "Version 1.0.7 · 9.8 MB · .exe file", as much of it as the server has said. */
	function fileLine({ path, file }: Kept): string {
		const { size, version } = about[path] ?? {};
		return [version && t('downloads.version', { version }), size && megabytes(size), words(file)]
			.filter(Boolean)
			.join(' · ');
	}

	let byHand = $state(false);
	let openIt = $state<OpenIt>();
	const download = (file: Kept) => openIt?.download(file);

	function install(): void {
		if (installApp.route) installApp.start();
		else byHand = true;
	}
</script>

{#snippet web()}
	<div class="way">
		<DownloadPicture kind={computer ? 'window' : device === 'ios' ? 'phone-news' : 'phone'} />
		<h2>{t('downloads.web')}</h2>
		<p class="note">{t('downloads.web.who')}</p>
		{#if inOwn || installApp.installed}
			<Button icon="check" disabled>{t('downloads.installed')}</Button>
		{:else}
			<Button variant="accent" onclick={install}>{t('downloads.install')}</Button>
		{/if}
	</div>
{/snippet}

{#snippet desktop()}
	<div class="way">
		<DownloadPicture kind="call" />
		<h2>{t('downloads.desktop')}</h2>
		<p class="note">{t('downloads.desktop.who')}</p>
		{#if computer}
			<div class="buttons">
				<Button data-testid={forHosts.testid} onclick={() => void download(forHosts)}
					>{t('downloads.download')}</Button
				>
				{#if zip}
					<Button
						variant="quiet"
						data-testid={zip.testid}
						aria-label={t('downloads.zipName')}
						onclick={() => void download(zip)}>{t('downloads.zipShort')}</Button
					>
				{/if}
			</div>
			<p class="note">
				{fileLine(forHosts)}
			</p>
		{:else}
			<p class="note">{t('downloads.onlyComputer')}</p>
		{/if}
	</div>
{/snippet}

{#snippet webName()}{t('downloads.web')}{/snippet}
{#snippet desktopName()}{t('downloads.desktop')}{/snippet}

<Page>
	{#if !roomy.current}
		<div class="ways" data-testid="download-ways">{@render web()}{@render desktop()}</div>
	{/if}
	<ComparisonTable
		caption={t('downloads.compare')}
		first={roomy.current ? web : webName}
		second={roomy.current ? desktop : desktopName}
		{groups}
	/>
	<p class="note under">
		{t('downloads.hdNote', { people: PEOPLE, up: upload })}
		{t('downloads.adults')}
	</p>
	<div class="buttons">
		<span class="note">{t('downloads.other')}</span>
		{#each others as each (each.id)}
			<Button
				variant="quiet"
				onclick={() => {
					shown = each;
					open = true;
				}}>{words(each.name)}</Button
			>
		{/each}
	</div>
	<SupportedSystems />
	{#if computer}
		<Versions {appFiles} {past} {about} {download} />
	{/if}
</Page>

<Dialog bind:open title={words(shown.name)}>
	{#if shown.id === 'computer'}
		<p>{t('downloads.onIt')}</p>
	{:else}
		<InstallSteps route={STEPS[shown.id]} />
	{/if}
</Dialog>

<Dialog bind:open={byHand} title={t('settings.installApp')}>
	<p>{t(system === 'mac' ? 'downloads.byHandMac' : 'downloads.byHand')}</p>
</Dialog>

<OpenIt bind:this={openIt} />

<style>
	.ways {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-4);
		padding-block: var(--space-3) var(--space-4);
		text-align: center;
	}
	.way {
		display: grid;
		align-content: start;
		justify-items: center;
		gap: var(--space-2);
		font-weight: var(--text-weight);
	}
	.way :global(svg:first-child) {
		max-width: 15rem;
	}
	h2 {
		margin: 0;
		font-size: 1.4rem;
	}
	.under {
		margin-block: var(--space-3) var(--space-5);
	}
	.buttons {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
	}
	p {
		margin: 0;
	}
	.note {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
</style>
