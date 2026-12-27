<script lang="ts">
	import { onMount } from 'svelte';
	import { isIos, type InstallRoute } from '#lib/core/install/install-route.ts';
	import { appFilePath } from '#lib/core/protocol/app-files.ts';
	import { BRAND } from '#lib/core/brand.ts';
	import { programPath, PROGRAM_SYSTEMS } from '#lib/core/sync/call-host.ts';
	import { UPLOAD_SHARE, uploadFor } from '#lib/core/sync/call-upload.ts';
	import { megabytes } from './megabytes.ts';
	import { downloadProgram, thisSystem } from '#lib/features/call-host/program-here.svelte.ts';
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

	const computer = thisPlatform() === 'desktop';
	const device: Device = computer ? 'computer' : isIos(thisBrowser()) ? 'ios' : 'android';
	const system = thisSystem();
	/** Our own app's file for this computer. Linux's web engine has no calls: a browser's app does. */
	const own = computer && system !== 'linux' ? system : undefined;
	const inOwn = ownApp();
	const hostName = `${BRAND.shortName} Host`;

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

	const PROGRAMS = {
		windows: { name: 'downloads.windows', short: 'downloads.windows', file: 'downloads.exe' },
		mac: { name: 'downloads.macName', short: 'downloads.macName', file: 'downloads.dmg' },
		linux: { name: 'downloads.linux', short: 'downloads.linuxShort', file: 'downloads.deb' }
	} as const;
	/** This computer's system first. */
	const systems = computer
		? PROGRAM_SYSTEMS.toSorted((a, b) => Number(b === system) - Number(a === system))
		: PROGRAM_SYSTEMS;

	/** The call 1080p's need is given for: a big game with its Storyteller. */
	const PEOPLE = 13;
	const upload = Math.ceil(uploadFor(PEOPLE, 1080) / UPLOAD_SHARE);
	/** Linux's program only carries calls, so the rest is the web app's there. */
	const onlyCalls = system === 'linux' && computer;
	const hd: ComparisonRow = [t('downloads.has.hd'), false, { when: t('downloads.has.hdIf') }];
	const webOnly = (key: MessageKey): ComparisonRow => [words(key), true, false];
	/** Not in the desktop app yet (Trevor, 2026-12-26: "Add a star ... as a coming soon feature"). */
	const soon = (key: MessageKey): ComparisonRow =>
		onlyCalls ? webOnly(key) : [words(key), true, SOON];
	const same: MessageKey[] = [
		'downloads.has.games',
		'downloads.has.calls',
		...({
			ios: ['downloads.has.kept', 'downloads.has.noBar'],
			android: ['downloads.has.noBar'],
			computer: ['downloads.has.window']
		}[device] as MessageKey[]),
		'downloads.has.updates'
	];
	const groups: ComparisonGroup[] = [
		{
			title: t('downloads.differs'),
			rows: [
				hd,
				onlyCalls
					? webOnly('downloads.has.notify')
					: [t('downloads.has.notify'), true, { when: t('downloads.has.notifyIf') }],
				// A Home Screen app on an iPhone leaves links to Safari.
				...(device === 'ios' ? [] : [soon('downloads.has.links')]),
				...(onlyCalls ? same.map(webOnly) : [])
			]
		},
		...(onlyCalls
			? []
			: [
					{
						title: t('downloads.same'),
						rows: same.map((key): ComparisonRow => [words(key), true, true])
					}
				])
	];

	const APP_ROWS = {
		windows: { name: 'downloads.windows', short: 'downloads.windows', file: 'downloads.exe' },
		'windows-zip': {
			name: 'downloads.zipName',
			short: 'downloads.zipWindows',
			file: 'downloads.zip'
		},
		mac: { name: 'downloads.macName', short: 'downloads.macName', file: 'downloads.dmg' }
	} as const;
	type AppRow = keyof typeof APP_ROWS;
	const appRow = (id: AppRow, version?: string): Kept => ({
		path: appFilePath(id, version),
		system: id === 'mac' ? 'mac' : 'windows',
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
	const APP_ORDER: AppRow[] =
		system === 'mac' ? ['mac', 'windows', 'windows-zip'] : ['windows', 'windows-zip', 'mac'];
	const appFiles = APP_ORDER.map((id) => appRow(id));
	const programs = systems.map((each): Kept => ({
		path: programPath(each),
		system: each,
		name: words(PROGRAMS[each].name),
		short: PROGRAMS[each].short,
		file: PROGRAMS[each].file,
		get: () => downloadProgram(each),
		testid: `download-${each}`
	}));
	/** What a host here downloads: our own app, or on Linux the program beside the browser. */
	const forHosts = own ? appFiles[0] : programs[0];
	const zip = own === 'windows' ? appFiles[1] : undefined;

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
		for (const { path } of [...appFiles, ...programs])
			void aboutInstaller(path).then((said) => (about[path] = said));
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
		<h2>{onlyCalls ? hostName : t('downloads.desktop')}</h2>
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
				{onlyCalls ? t('downloads.beside') : fileLine(forHosts)}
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
		<Versions {appFiles} {programs} {past} {about} {download} />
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
