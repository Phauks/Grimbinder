<script lang="ts">
	import { onMount } from 'svelte';
	import { isIos, type InstallRoute } from '#lib/core/install/install-route.ts';
	import { appFilePath, type ComputerSystem } from '#lib/core/protocol/app-files.ts';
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
	import {
		aboutInstaller,
		downloadInstaller,
		olderVersions,
		type Installer
	} from '#lib/ui/installer.ts';
	import { appDownloaded } from '#lib/ui/app-here.ts';
	import { ownApp } from '#lib/ui/own-app.ts';
	import ComparisonTable, {
		SOON,
		type ComparisonGroup,
		type ComparisonRow
	} from '#lib/ui/table/ComparisonTable.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import DownloadPicture from './DownloadPicture.svelte';
	import type { Kept, PastVersion } from './kept.ts';
	import Versions from './Versions.svelte';

	/**
	 * Downloads: the web app and the desktop app side by side, what differs first (Trevor,
	 * 2026-12-26: "we do not properly delineate the difference in features between the PWA and the
	 * installed app"), each with a picture and one button. Every version and checksum is under
	 * them on the page. The browser's install comes first, as it has the notifications and room
	 * links; our own app (plan M205) is for hosts (Trevor picked "Browser install first, app for
	 * hosts").
	 */
	type Device = 'ios' | 'android' | 'computer';

	const words = (key: MessageKey): string => (t as (key: MessageKey) => string)(key);

	/** This computer's system, from its browser. */
	function thisSystem(): ComputerSystem {
		if (/Windows/.test(navigator.userAgent)) return 'windows';
		return /Mac OS X|Macintosh/.test(navigator.userAgent) ? 'mac' : 'linux';
	}
	const computer = thisPlatform() === 'desktop';
	const device: Device = computer ? 'computer' : isIos(thisBrowser()) ? 'ios' : 'android';
	const system = thisSystem();
	const inOwn = ownApp();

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

	const APP_ROWS = {
		windows: { name: 'downloads.windows', short: 'downloads.windows', file: 'downloads.exe' },
		'windows-zip': {
			name: 'downloads.zipName',
			short: 'downloads.zipWindows',
			file: 'downloads.zip'
		},
		mac: { name: 'downloads.macName', short: 'downloads.macName', file: 'downloads.dmg' },
		linux: { name: 'downloads.linux', short: 'downloads.linuxShort', file: 'downloads.deb' }
	} as const;
	type AppRow = keyof typeof APP_ROWS;
	const appRow = (id: AppRow, version?: string): Kept => ({
		path: appFilePath(id, version),
		system: id === 'windows-zip' ? 'windows' : id,
		name: words(APP_ROWS[id].name),
		short: APP_ROWS[id].short,
		file: APP_ROWS[id].file,
		get: async () => {
			const got = await downloadInstaller(appFilePath(id, version));
			if (got) appDownloaded();
			return got;
		},
		testid: `download-app-${id}`
	});
	/** This computer's first. */
	const APP_ORDER = (Object.keys(APP_ROWS) as AppRow[]).toSorted(
		(a, b) => Number(b.startsWith(system)) - Number(a.startsWith(system))
	);
	const appFiles = APP_ORDER.map((id) => appRow(id));
	const forHosts = appFiles[0];
	const zip = system === 'windows' ? appFiles[1] : undefined;

	let past = $state<PastVersion[]>([]);
	async function readOlder(): Promise<void> {
		past = (await olderVersions()).map(({ version, at, files: kept }) => ({
			version,
			at,
			files: APP_ORDER.flatMap((id) => {
				const one = kept.find(({ file }) => file === id);
				return one ? [{ ...appRow(id, version), size: one.size, hash: one.hash }] : [];
			})
		}));
	}

	let about = $state<Record<string, Installer>>({});
	onMount(() => {
		if (!computer) return;
		void readOlder();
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
	let opening = $state(false);

	function install(): void {
		if (installApp.route) installApp.start();
		else byHand = true;
	}

	async function download(file: Kept): Promise<void> {
		if (await file.get()) opening = true;
		else toast(t('downloads.cantGet'));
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

<Page title={t('shell.navDownloads')}>
	<ComparisonTable caption={t('downloads.compare')} first={web} second={desktop} {groups} />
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

<Dialog bind:open={opening} title={t('downloads.opening')}>
	<ol>
		<li>{t('downloads.openFile')}</li>
		{#if system !== 'linux'}<li>{t(`voice.mine.first.${system}`)}</li>{/if}
		<li>{t('downloads.then')}</li>
	</ol>
</Dialog>

<style>
	.way {
		display: grid;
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
	ol {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding-inline-start: 1.4em;
	}
	p {
		margin: 0;
	}
	.note {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
</style>
