<script lang="ts">
	import { APP_NAME, BRAND } from '#lib/core/brand.ts';
	import { PROGRAM_VERSION, type ProgramSystem } from '#lib/core/sync/call-host.ts';
	import type { MessageKey } from '#lib/i18n/catalog.ts';
	import { locale, t } from '#lib/i18n/locale.svelte.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import SectionStack from '#lib/ui/layout/SectionStack.svelte';
	import type { Installer } from '#lib/ui/installer.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import CopyButton from '#lib/ui/share/CopyButton.svelte';
	import type { Kept, PastVersion } from './kept.ts';
	import { megabytes } from './megabytes.ts';

	/** Every installer we keep, with older versions and checksums (Trevor, 2026-12-26). */
	interface Props {
		open: boolean;
		system: ProgramSystem;
		appFiles: Kept[];
		programs: Kept[];
		/** Until they are known, undefined. */
		past: PastVersion[] | undefined;
		about: Record<string, Installer>;
		fileLine: (file: Kept, version?: string) => string;
		download: (file: Kept) => Promise<void>;
	}
	let {
		open = $bindable(),
		system,
		appFiles,
		programs,
		past,
		about,
		fileLine,
		download
	}: Props = $props();

	const CHECKS = {
		windows: 'Get-FileHash *',
		mac: 'shasum -a 256 *',
		linux: 'sha256sum *'
	} as const;
	const hostName = `${BRAND.shortName} Host`;
	const words = (key: MessageKey): string => (t as (key: MessageKey) => string)(key);
	const day = $derived(new Intl.DateTimeFormat(locale.current, { dateStyle: 'medium' }));
	const groups = $derived([
		{ title: APP_NAME, files: appFiles, version: undefined },
		{ title: hostName, files: programs, version: PROGRAM_VERSION }
	]);
</script>

{#snippet group<T extends Kept>(title: string, tab: string, files: T[], line: (file: T) => string)}
	<section>
		<h3>{title}</h3>
		<ul data-testid="downloads-{tab}">
			{#each files as file (file.path)}
				<ItemRow icon="installApp" name={file.name} line={line(file)}>
					{#snippet end()}
						{#if tab === 'checksums'}
							<CopyButton
								label={t('downloads.checksumCopy', { file: file.name })}
								text={about[file.path]?.hash}
								failed={t('downloads.checksumFailed')}
							/>
						{:else}
							<IconButton
								icon="download"
								label={t('downloads.get', { file: file.name })}
								onclick={() => void download(file)}
							/>
						{/if}
					{/snippet}
				</ItemRow>
			{/each}
		</ul>
	</section>
{/snippet}

<Dialog bind:open title={t('downloads.files')} size="wide">
	<Tabs
		steady
		segmented
		label={t('downloads.files')}
		tabs={[
			{ value: 'newest', label: t('downloads.newest') },
			{ value: 'older', label: t('downloads.older') },
			{ value: 'checksums', label: t('downloads.checksums') }
		]}
	>
		{#snippet panel(tab)}
			{#if tab === 'older' && !past?.length}
				<NoneState fill icon="download" text={t('none.olderVersions')} />
			{:else if tab === 'older'}
				<SectionStack>
					{#each past as { version, at, files } (version)}
						{@render group(
							[t('downloads.version', { version }), day.format(new Date(at))].join(' · '),
							tab,
							files,
							({ size, file }) => [megabytes(size), words(file)].join(' · ')
						)}
					{/each}
				</SectionStack>
			{:else}
				<SectionStack>
					{#each groups as { title, files, version } (title)}
						{@render group(title, tab, files, (file) =>
							tab === 'newest'
								? fileLine(file, version)
								: (about[file.path]?.hash ?? t('downloads.checksumNone'))
						)}
					{/each}
				</SectionStack>
				<p class="note">
					{#if tab === 'newest'}
						{t('downloads.processor')}
					{:else}
						{t(`downloads.checksumHow.${system}`)} <code>{CHECKS[system]}</code>
					{/if}
				</p>
			{/if}
		{/snippet}
	</Tabs>
</Dialog>

<style>
	h3 {
		margin: 0;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.note {
		margin: var(--space-3) 0 0;
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
</style>
