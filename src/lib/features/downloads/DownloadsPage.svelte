<script lang="ts">
	import { onMount, type ComponentProps, type Snippet } from 'svelte';
	import { isIos, type InstallRoute } from '#lib/core/install/install-route.ts';
	import { appFilePath } from '#lib/core/protocol/app-files.ts';
	import { programPath, PROGRAM_SYSTEMS, PROGRAM_VERSION } from '#lib/core/sync/call-host.ts';
	import { megabytes } from './megabytes.ts';
	import { downloadProgram, thisSystem } from '#lib/features/call-host/program-here.svelte.ts';
	import { thisBrowser } from '#lib/features/settings/data/keep-data.ts';
	import { installApp } from '#lib/features/settings/install-app.svelte.ts';
	import InstallSteps from '#lib/features/settings/InstallSteps.svelte';
	import { thisPlatform } from '#lib/features/voice/call-media.ts';
	import type { MessageKey } from '#lib/i18n/catalog.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import {
		aboutInstaller,
		downloadInstaller,
		olderVersions,
		type Installer
	} from '#lib/ui/installer.ts';
	import { ownApp } from '#lib/ui/own-app.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import AllFiles from './AllFiles.svelte';
	import DownloadPicture from './DownloadPicture.svelte';
	import type { Kept, PastVersion } from './kept.ts';

	/**
	 * Downloads (Trevor, 2026-12-26: "front and center ... the real tangible benefits maybe with
	 * visuals, and then just easy to download sections"): a card for everyone and a card for
	 * hosts, each a picture, what it gives and one button. The browser's install comes first on a
	 * computer, as it has the notifications and room links; our own app (plan M205) is for hosts
	 * (Trevor, 2026-12-26, picked "Browser install first, app for hosts", "Lead with hosting free
	 * hd"). Every file, its checksum and its older versions are in All files.
	 */
	type Picture = ComponentProps<typeof DownloadPicture>['kind'];
	type Device = 'ios' | 'android' | 'computer';

	const words = (key: MessageKey): string => (t as (key: MessageKey) => string)(key);

	const computer = thisPlatform() === 'desktop';
	const device: Device = computer ? 'computer' : isIos(thisBrowser()) ? 'ios' : 'android';
	const system = thisSystem();
	/** Our own app's file for this computer. Linux's web engine has no calls: a browser's app does. */
	const own = computer && system !== 'linux' ? system : undefined;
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

	const PROGRAMS = {
		windows: { name: 'downloads.windows', file: 'downloads.exe' },
		mac: { name: 'downloads.macName', file: 'downloads.dmg' },
		linux: { name: 'downloads.linux', file: 'downloads.deb' }
	} as const;
	/** This computer's system first. */
	const systems = computer
		? PROGRAM_SYSTEMS.toSorted((a, b) => Number(b === system) - Number(a === system))
		: PROGRAM_SYSTEMS;

	/** What each way of getting the app gives that a browser's tab doesn't. */
	const GIVES: Record<Device, { title: MessageKey; lines: MessageKey[] }> = {
		ios: {
			title: 'downloads.onHome',
			lines: ['downloads.gives.notify', 'downloads.gives.kept']
		},
		android: { title: 'downloads.onHome', lines: ['downloads.gives.noBar', 'downloads.gives.app'] },
		computer: {
			title: 'downloads.ownWindow',
			lines: ['downloads.gives.tabs', 'downloads.gives.links']
		}
	};
	const HOST_GIVES: MessageKey[] = ['downloads.gives.carries', 'downloads.gives.players'];

	const APP_ROWS = {
		windows: { name: 'downloads.windows', file: 'downloads.exe' },
		'windows-zip': { name: 'downloads.zipName', file: 'downloads.zip' },
		mac: { name: 'downloads.macName', file: 'downloads.dmg' }
	} as const;
	type AppRow = keyof typeof APP_ROWS;
	const appRow = (id: AppRow, version?: string): Kept => ({
		path: appFilePath(id, version),
		name: words(APP_ROWS[id].name),
		file: APP_ROWS[id].file,
		get: () => downloadInstaller(appFilePath(id, version)),
		testid: `download-app-${id}`
	});
	const APP_ORDER: AppRow[] =
		system === 'mac' ? ['mac', 'windows', 'windows-zip'] : ['windows', 'windows-zip', 'mac'];
	const appFiles = APP_ORDER.map((id) => appRow(id));
	const programs = systems.map((each): Kept => ({
		path: programPath(each),
		name: words(PROGRAMS[each].name),
		file: PROGRAMS[each].file,
		get: () => downloadProgram(each),
		testid: `download-${each}`
	}));
	/** What a host here downloads: our own app, or on Linux the program beside the browser. */
	const forHosts = own ? appFiles[0] : programs[0];
	const zip = own === 'windows' ? appFiles[1] : undefined;

	/** The app's older versions, once All files is open. */
	let past = $state<PastVersion[]>();
	async function showFiles(): Promise<void> {
		files = true;
		past ??= (await olderVersions()).map(({ version, at, files: kept }) => ({
			version,
			at,
			files: APP_ORDER.flatMap((id) => {
				const one = kept.find(({ file }) => file === id);
				return one ? [{ ...appRow(id, version), size: one.size }] : [];
			})
		}));
	}

	let about = $state<Record<string, Installer>>({});
	onMount(() => {
		for (const { path } of [...appFiles, ...programs])
			void aboutInstaller(path).then((said) => (about[path] = said));
	});
	/** "Version 1.0.7 · 9.8 MB · .exe file", as much of it as the server has said. */
	function fileLine({ path, file }: Kept, version = about[path]?.version): string {
		const size = about[path]?.size;
		return [version && t('downloads.version', { version }), size && megabytes(size), words(file)]
			.filter(Boolean)
			.join(' · ');
	}

	let byHand = $state(false);
	let opening = $state(false);
	let files = $state(false);

	function install(): void {
		if (installApp.route) installApp.start();
		else byHand = true;
	}

	async function download(file: Kept): Promise<void> {
		if (await file.get()) opening = true;
		else toast(t('downloads.cantGet'));
	}
</script>

{#snippet card(title: string, lines: MessageKey[], picture: Picture, end: Snippet)}
	<section class="card" aria-label={title}>
		<DownloadPicture kind={picture} />
		<h2>{title}</h2>
		<ul class="gives">
			{#each lines as line (line)}<li><Icon name="check" />{words(line)}</li>{/each}
		</ul>
		<div class="end">{@render end()}</div>
	</section>
{/snippet}

{#snippet everyone()}
	{#if inOwn || installApp.installed}
		<Button icon="check" disabled>{t('downloads.installed')}</Button>
	{:else}
		<Button variant="accent" icon="installApp" onclick={install}>{t('settings.installApp')}</Button>
	{/if}
	<p class="note">
		{inOwn ? t('downloads.version', { version: inOwn.version }) : t('downloads.fromBrowser')}
	</p>
{/snippet}

{#snippet hosts()}
	{#if computer}
		<div class="buttons">
			<Button
				variant={own ? 'solid' : 'accent'}
				icon="download"
				data-testid={forHosts.testid}
				onclick={() => void download(forHosts)}>{t('downloads.download')}</Button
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
		<p class="note">{fileLine(forHosts, own ? undefined : PROGRAM_VERSION)}</p>
		<p class="note">{t('downloads.adults')}</p>
	{:else}
		<p class="note">{t('downloads.onlyComputer')}</p>
	{/if}
{/snippet}

<Page title={t('shell.navDownloads')}>
	<div class="cards">
		{@render card(
			words(GIVES[device].title),
			GIVES[device].lines,
			computer ? 'window' : device === 'ios' ? 'phone-news' : 'phone',
			everyone
		)}
		{@render card(t('downloads.gives.hd'), HOST_GIVES, 'call', hosts)}
	</div>
	<div class="more">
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
			<Button variant="quiet" icon="download" onclick={() => void showFiles()}
				>{t('downloads.files')}</Button
			>
		{/if}
	</div>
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
		<li>{t(`voice.mine.first.${system}`)}</li>
		<li>{t('downloads.then')}</li>
	</ol>
	{#if own}<p class="note">{t('downloads.appLacks')}</p>{/if}
</Dialog>

<AllFiles bind:open={files} {system} {appFiles} {programs} {past} {about} {fileLine} {download} />

<style>
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
		gap: var(--space-4);
	}
	.card {
		display: grid;
		grid-template-rows: auto auto auto 1fr;
		justify-items: center;
		gap: var(--space-3);
		padding: var(--space-5) var(--space-4);
		border: var(--card-border);
		border-radius: var(--card-radius);
		background: var(--card-background);
		text-align: center;
	}
	h2 {
		margin: 0;
		font-size: 1.6rem;
	}
	.gives {
		display: grid;
		align-content: start;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
		text-align: start;
	}
	.gives li {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.gives :global(.icon) {
		flex: none;
		color: var(--heading);
	}
	.end {
		display: grid;
		align-content: start;
		justify-items: center;
		gap: var(--space-2);
	}
	.buttons,
	.more {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
	}
	.more {
		gap: var(--space-3) var(--space-6);
		margin-top: var(--space-4);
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
