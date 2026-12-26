<script lang="ts">
	import { onMount } from 'svelte';
	import { BRAND, APP_NAME } from '#lib/core/brand.ts';
	import { isIos, type InstallRoute } from '#lib/core/install/install-route.ts';
	import { appFilePath, type AppFile } from '#lib/core/protocol/app-files.ts';
	import { programPath, PROGRAM_SYSTEMS, PROGRAM_VERSION } from '#lib/core/sync/call-host.ts';
	import { downloadProgram, thisSystem } from '#lib/features/call-host/program-here.svelte.ts';
	import { thisBrowser } from '#lib/features/settings/data/keep-data.ts';
	import { installApp } from '#lib/features/settings/install-app.svelte.ts';
	import InstallSteps from '#lib/features/settings/InstallSteps.svelte';
	import { thisPlatform } from '#lib/features/voice/call-media.ts';
	import type { MessageKey } from '#lib/i18n/catalog.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Panel from '#lib/ui/layout/Panel.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { aboutInstaller, downloadInstaller, type Installer } from '#lib/ui/installer.ts';
	import { ownApp } from '#lib/ui/own-app.ts';
	import CopyButton from '#lib/ui/share/CopyButton.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';

	/**
	 * Downloads (Trevor, 2026-12-25: "Mock it, call it Downloads", picked "A: This device
	 * first"): the app on the device in hand, then how other devices get it, and beside them the
	 * program that carries a call on the host's computer, for this computer's system first. On
	 * Windows and Mac our own app (plan M205) does that too, so it is offered to hosts: anyone
	 * else has more from the browser's install, with its notifications and room links (Trevor,
	 * 2026-12-26, picked "Browser install first, app for hosts").
	 */
	type Device = 'ios' | 'android' | 'computer';

	const words = (key: MessageKey): string => (t as (key: MessageKey) => string)(key);

	const computer = thisPlatform() === 'desktop';
	const device: Device = computer ? 'computer' : isIos(thisBrowser()) ? 'ios' : 'android';
	const system = thisSystem();
	/** Our own app's file for this computer. Linux's web engine has no calls: a browser's app does. */
	const own = computer && system !== 'linux' ? system : undefined;
	const inOwn = ownApp();

	/** An app's own web view can't install: it gets the way out to a browser instead. */
	const inApp = $derived(installApp.route === 'android-in-app');

	const OTHERS = [
		{ id: 'ios', icon: 'installApp', name: 'downloads.ios', line: 'downloads.iosLine' },
		{ id: 'android', icon: 'installApp', name: 'downloads.android', line: 'downloads.browserLine' },
		{
			id: 'computer',
			icon: 'browserMenu',
			name: 'downloads.computer',
			line: 'downloads.openThere'
		}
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

	/** What each way of getting the app gives over the website, and the program for hosts. */
	const APP_GIVES: Record<Device, MessageKey[]> = {
		ios: ['downloads.gives.notify', 'downloads.gives.kept', 'downloads.gives.fullScreen'],
		android: ['downloads.gives.fullScreen', 'downloads.gives.home'],
		computer: ['downloads.gives.window', 'downloads.gives.links']
	};
	const OWN_GIVES: MessageKey[] = ['downloads.gives.hd', 'downloads.gives.builtIn'];
	const HOST_GIVES: MessageKey[] = [
		'downloads.gives.hd',
		'downloads.gives.players',
		'downloads.gives.browser'
	];

	/** A file on this page, and what our server says of it. */
	interface Kept {
		path: string;
		name: string;
		/** What kind of file it is. */
		file: MessageKey;
		get: () => Promise<boolean>;
		testid: string;
	}
	const appRow = (name: string, id: AppFile, file: MessageKey): Kept => ({
		path: appFilePath(id),
		name,
		file,
		get: () => downloadInstaller(appFilePath(id)),
		testid: `download-app-${id}`
	});
	const appFiles: Kept[] = !own
		? []
		: own === 'mac'
			? [appRow(APP_NAME, 'mac', 'downloads.dmg')]
			: [
					appRow(APP_NAME, 'windows', 'downloads.exe'),
					appRow(t('downloads.zipName'), 'windows-zip', 'downloads.zip')
				];
	const programs = systems.map((each): Kept => ({
		path: programPath(each),
		name: words(PROGRAMS[each].name),
		file: PROGRAMS[each].file,
		get: () => downloadProgram(each),
		testid: `download-${each}`
	}));
	/** The one most hosts here want, where the browser's install isn't offered above it. */
	const best = computer && !own ? programs[0] : undefined;

	let about = $state<Record<string, Installer>>({});
	onMount(() => {
		for (const { path } of [...appFiles, ...programs])
			void aboutInstaller(path).then((said) => (about[path] = said));
	});
	/** "Version 1.0.7 · 9.8 MB · .exe file", as much of it as the server has said. */
	function fileLine({ path, file }: Kept, version = about[path]?.version): string {
		const size = about[path]?.size;
		return [
			version && t('downloads.version', { version }),
			size && t('downloads.size', { size: (size / 1e6).toFixed(1) }),
			words(file)
		]
			.filter(Boolean)
			.join(' · ');
	}

	/** The files whose checksums are open, and what shows them on this computer. */
	let checked = $state<Kept[]>([]);
	let checking = $state(false);
	const CHECKS = {
		windows: 'Get-FileHash *',
		mac: 'shasum -a 256 *',
		linux: 'sha256sum *'
	} as const;

	async function download(file: Promise<boolean>): Promise<void> {
		if (!(await file)) toast(t('downloads.cantGet'));
	}
</script>

<!-- The browser's own prompt where it offers one. The button keeps its place until it does, so
     nothing moves when the offer arrives a moment after the page. -->
{#snippet installRow(line: MessageKey)}
	<ul>
		<ItemRow icon="installApp" name={APP_NAME} line={words(line)} wrap>
			{#snippet end()}<Button
					variant="accent"
					icon="installApp"
					disabled={installApp.route !== 'prompt'}
					onclick={() => installApp.start()}>{t('settings.installApp')}</Button
				>{/snippet}
		</ItemRow>
	</ul>
{/snippet}

{#snippet gives(lines: MessageKey[])}
	<ul class="gives" aria-label={t('downloads.gives')}>
		{#each lines as line (line)}<li><Icon name="check" />{words(line)}</li>{/each}
	</ul>
{/snippet}

{#snippet fileRow(each: Kept, icon: 'installApp' | 'download', version?: string)}
	<ItemRow {icon} name={each.name} line={fileLine(each, version)} wrap>
		{#snippet end()}
			{#if computer}
				<Button
					variant={each === best ? 'accent' : 'quiet'}
					icon="download"
					data-testid={each.testid}
					onclick={() => void download(each.get())}>{t('downloads.download')}</Button
				>
			{/if}
		{/snippet}
	</ItemRow>
{/snippet}

{#snippet checksums(files: Kept[])}
	{#if computer}
		<div>
			<Button
				variant="quiet"
				onclick={() => {
					checked = files;
					checking = true;
				}}>{t('downloads.checksums')}</Button
			>
		</div>
	{/if}
{/snippet}

<Page title={t('shell.navDownloads')}>
	{#snippet subtitle()}{t('downloads.sub')}{/snippet}
	<Panel first>
		<PageSection title={t(computer ? 'downloads.onComputer' : 'downloads.onDevice')} card>
			{#if inOwn}
				<ul>
					<ItemRow
						icon="check"
						name={APP_NAME}
						line={t('downloads.ownVersion', { version: inOwn.version })}
					/>
				</ul>
			{/if}
			{#if !inOwn}{@render gives(APP_GIVES[device])}{/if}
			{#if inOwn}
				<!-- Nothing more to get. -->
			{:else if installApp.installed}
				<ul>
					<ItemRow icon="check" name={APP_NAME} line={t('downloads.installed')} />
				</ul>
			{:else if device === 'ios' || inApp}
				<InstallSteps route={installApp.route} />
			{:else if device === 'android'}
				{@render installRow('downloads.fromBrowser')}
				<p class="note">{t('downloads.orMenu')}</p>
				<InstallSteps route="android-menu" />
			{:else}
				{@render installRow('downloads.fromBrowser')}
				<p class="note">{t(system === 'mac' ? 'downloads.byHandMac' : 'downloads.byHand')}</p>
			{/if}
		</PageSection>
		<PageSection title={t('downloads.other')} card>
			<ul>
				{#each others as each (each.id)}
					<ItemRow
						icon={each.icon}
						name={words(each.name)}
						line={words(each.line)}
						onclick={() => {
							shown = each;
							open = true;
						}}
					/>
				{/each}
			</ul>
		</PageSection>
		{#snippet second()}
			{#if own}
				<PageSection title={t('downloads.forHosts')} card>
					{@render gives(OWN_GIVES)}
					<ul data-testid="downloads-app">
						{#each appFiles as each (each.path)}{@render fileRow(each, 'installApp')}{/each}
					</ul>
					<p>{t(`voice.mine.first.${own}`)}</p>
					<p class="note">{t('downloads.appLacks')}</p>
					{@render checksums(appFiles)}
				</PageSection>
			{/if}
			<PageSection title={t('downloads.host', { program: `${BRAND.shortName} Host` })} card>
				<p>{t('downloads.hostWhat')}</p>
				{@render gives(HOST_GIVES)}
				{#if !computer}<p><strong>{t('downloads.onlyComputer')}</strong></p>{/if}
				<ul data-testid="downloads-programs">
					{#each programs as each (each.path)}
						{@render fileRow(each, 'download', PROGRAM_VERSION)}
					{/each}
				</ul>
				<p class="note">{t('downloads.then')}</p>
				<p class="note">{t('downloads.processor')}</p>
				{@render checksums(programs)}
			</PageSection>
		{/snippet}
	</Panel>
</Page>

<Dialog bind:open title={words(shown.name)}>
	{#if shown.id === 'computer'}
		<p>{t('downloads.onIt')}</p>
	{:else}
		<InstallSteps route={STEPS[shown.id]} />
	{/if}
</Dialog>

<Dialog bind:open={checking} title={t('downloads.checksums')}>
	<p>{t('downloads.checksumWhat')}</p>
	<ul class="checksums" data-testid="downloads-checksums">
		{#each checked as each (each.path)}
			{@const hash = about[each.path]?.hash}
			<li>
				<div>
					<strong>{each.name}</strong>
					<code>{hash ?? t('downloads.checksumNone')}</code>
				</div>
				<CopyButton
					label={t('downloads.checksumCopy', { file: each.name })}
					text={hash}
					failed={t('downloads.checksumFailed')}
				/>
			</li>
		{/each}
	</ul>
	<p>{t(`downloads.checksumHow.${system}`)}</p>
	<p><code>{CHECKS[system]}</code></p>
</Dialog>

<style>
	.checksums {
		margin-block: var(--space-3);
	}
	.gives {
		display: grid;
		gap: var(--space-1);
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
	.checksums li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
		padding-block: var(--space-2);
		border-bottom: var(--card-border);
	}
	.checksums div {
		display: grid;
		gap: var(--space-1);
	}
	code {
		overflow-wrap: anywhere;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	p {
		margin: 0;
	}
	.note {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
</style>
