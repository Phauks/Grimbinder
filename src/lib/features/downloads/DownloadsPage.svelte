<script lang="ts">
	import { onMount } from 'svelte';
	import { BRAND, APP_NAME } from '#lib/core/brand.ts';
	import { isIos, type InstallRoute } from '#lib/core/install/install-route.ts';
	import { appFilePath } from '#lib/core/protocol/app-files.ts';
	import {
		programPath,
		PROGRAM_SYSTEMS,
		PROGRAM_VERSION,
		type ProgramSystem
	} from '#lib/core/sync/call-host.ts';
	import { downloadProgram, thisSystem } from '#lib/features/call-host/program-here.svelte.ts';
	import { thisBrowser } from '#lib/features/settings/data/keep-data.ts';
	import { installApp } from '#lib/features/settings/install-app.svelte.ts';
	import InstallSteps from '#lib/features/settings/InstallSteps.svelte';
	import { thisPlatform } from '#lib/features/voice/call-media.ts';
	import type { MessageKey } from '#lib/i18n/catalog.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Panel from '#lib/ui/layout/Panel.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { downloadInstaller, installerSize } from '#lib/ui/installer.ts';
	import { ownApp } from '#lib/ui/own-app.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';

	/**
	 * Downloads (Trevor, 2026-12-25: "Mock it, call it Downloads", picked "A: This device
	 * first"): the app on the device in hand, then how other devices get it, and beside them the
	 * program that carries a call on the host's computer, for this computer's system first. Windows
	 * and Mac get our own app (plan M205), which carries calls itself.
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

	let sizes = $state<Partial<Record<ProgramSystem, number>>>({});
	let ownSize = $state<number>();
	onMount(() => {
		for (const each of PROGRAM_SYSTEMS) {
			void installerSize(programPath(each)).then((size) => (sizes[each] = size));
		}
		if (own) void installerSize(appFilePath(own)).then((size) => (ownSize = size));
	});
	/** "9.8 MB · .exe file", the size once the server has said it. */
	function fileLine(each: ProgramSystem, bytes = sizes[each]): string {
		const file = words(PROGRAMS[each].file);
		return bytes ? `${t('downloads.size', { size: (bytes / 1e6).toFixed(1) })} · ${file}` : file;
	}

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
			{:else if own}
				<ul>
					<ItemRow icon="installApp" name={APP_NAME} line={fileLine(own, ownSize)} wrap>
						{#snippet end()}<Button
								variant="accent"
								icon="download"
								data-testid="download-app"
								onclick={() => void download(downloadInstaller(appFilePath(own)))}
								>{t('downloads.download')}</Button
							>{/snippet}
					</ItemRow>
				</ul>
				<p>{t(`voice.mine.first.${own}`)}</p>
				<p class="note">{t('downloads.appDoes')}</p>
			{:else if installApp.installed}
				<ul>
					<ItemRow icon="check" name={APP_NAME} line={t('downloads.installed')} />
				</ul>
			{:else if device === 'ios' || inApp}
				<InstallSteps route={installApp.route} />
			{:else if device === 'android'}
				{@render installRow('downloads.homeScreen')}
				<p class="note">{t('downloads.orMenu')}</p>
				<InstallSteps route="android-menu" />
			{:else}
				{@render installRow('downloads.ownWindow')}
				<p class="note">{t('downloads.byHand')}</p>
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
			<PageSection title={t('downloads.host', { program: `${BRAND.shortName} Host` })} card>
				<p>{t('downloads.hostWhat')}</p>
				{#if !computer}<p><strong>{t('downloads.onlyComputer')}</strong></p>{/if}
				<ul data-testid="downloads-programs">
					{#each systems as each (each)}
						<ItemRow icon="download" name={words(PROGRAMS[each].name)} line={fileLine(each)} wrap>
							{#snippet end()}
								{#if computer}
									<Button
										variant={each === system && !own ? 'accent' : 'quiet'}
										icon="download"
										data-testid="download-{each}"
										onclick={() => void download(downloadProgram(each))}
										>{t('downloads.download')}</Button
									>
								{/if}
							{/snippet}
						</ItemRow>
					{/each}
				</ul>
				{#if own}<p>{t('downloads.hostOr')}</p>{/if}
				<p class="note">{t('downloads.then')}</p>
				<p class="note">{t('downloads.version', { version: PROGRAM_VERSION })}</p>
			</PageSection>
		{/snippet}
	</Panel>
</Page>

<Dialog bind:open title={words(shown.name)}>
	{#if shown.id === 'computer'}
		<p>{t('downloads.onIt')}</p>
		<p>{t('downloads.onLinux')}</p>
	{:else}
		<InstallSteps route={STEPS[shown.id]} />
	{/if}
</Dialog>

<style>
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
