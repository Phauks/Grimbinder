<script lang="ts">
	import { APP_NAME, BRAND } from '#lib/core/brand.ts';
	import { PROGRAM_VERSION, type ProgramSystem } from '#lib/core/sync/call-host.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import SectionStack from '#lib/ui/layout/SectionStack.svelte';
	import type { Installer } from '#lib/ui/installer.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import CopyButton from '#lib/ui/share/CopyButton.svelte';
	import type { Kept } from './kept.ts';

	/** Every installer we keep, and its checksum (Trevor, 2026-12-26). */
	interface Props {
		open: boolean;
		system: ProgramSystem;
		appFiles: Kept[];
		programs: Kept[];
		about: Record<string, Installer>;
		fileLine: (file: Kept, version?: string) => string;
		download: (file: Kept) => Promise<void>;
	}
	let {
		open = $bindable(),
		system,
		appFiles,
		programs,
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
	const groups = $derived(
		[
			{ title: APP_NAME, files: appFiles, version: undefined },
			{ title: hostName, files: programs, version: PROGRAM_VERSION }
		].filter(({ files }) => files.length)
	);
</script>

<Dialog bind:open title={t('downloads.files')} size="wide">
	<Tabs
		steady
		segmented
		label={t('downloads.files')}
		tabs={[
			{ value: 'files', label: t('downloads.newest') },
			{ value: 'checksums', label: t('downloads.checksums') }
		]}
	>
		{#snippet panel(tab)}
			<SectionStack>
				{#each groups as { title, files, version } (title)}
					<section>
						<h3>{title}</h3>
						<ul data-testid="downloads-{tab}">
							{#each files as file (file.path)}
								{@const hash = about[file.path]?.hash}
								<ItemRow
									icon="download"
									name={file.name}
									line={tab === 'files'
										? fileLine(file, version)
										: (hash ?? t('downloads.checksumNone'))}
								>
									{#snippet end()}
										{#if tab === 'files'}
											<IconButton
												icon="download"
												label={t('downloads.get', { file: file.name })}
												onclick={() => void download(file)}
											/>
										{:else}
											<CopyButton
												label={t('downloads.checksumCopy', { file: file.name })}
												text={hash}
												failed={t('downloads.checksumFailed')}
											/>
										{/if}
									{/snippet}
								</ItemRow>
							{/each}
						</ul>
					</section>
				{/each}
			</SectionStack>
			<p class="note">
				{#if tab === 'files'}
					{t('downloads.processor')}
				{:else}
					{t(`downloads.checksumHow.${system}`)} <code>{CHECKS[system]}</code>
				{/if}
			</p>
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
