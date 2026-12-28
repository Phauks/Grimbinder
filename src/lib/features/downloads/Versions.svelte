<script lang="ts">
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import type { Installer } from '#lib/ui/installer.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CopyButton from '#lib/ui/share/CopyButton.svelte';
	import CheckFile from './CheckFile.svelte';
	import type { Kept, Known, PastVersion } from './kept.ts';
	import { downloadChecksums, hasChecksums } from './ours.ts';
	import SystemIcon from './SystemIcon.svelte';
	import VersionList from './VersionList.svelte';

	/**
	 * The newest installers and their checksums, on the page itself (Trevor, 2026-12-26: "No popup
	 * modal for versions"), with older ones a page away (2026-12-27: "download page shows newest,
	 * with older in an archive page"). A download is checked against every version we keep.
	 */
	interface Props {
		appFiles: Kept[];
		past: PastVersion[];
		about: Record<string, Installer>;
		download: (file: Kept) => void;
	}
	let { appFiles, past, about, download }: Props = $props();

	const sized = (files: Kept[]) =>
		files.map((file) => ({ ...file, size: about[file.path]?.size, hash: about[file.path]?.hash }));
	const versions = $derived([
		{
			version: about[appFiles[0].path]?.version,
			when: t('downloads.newest'),
			files: sized(appFiles)
		},
		...past
	]);
	/** Whether our server has answered for every newest file, so their checksums' file is whole. */
	const answered = $derived(appFiles.every(({ path }) => about[path]));
	/** Every version's files, for a download to be checked against. */
	const known = $derived(
		versions.flatMap(({ version, files }): Known[] =>
			files.map(({ name, size, hash }) => ({
				name: [version, name].filter(Boolean).join(' · '),
				size,
				hash
			}))
		)
	);
</script>

<PageSection title={t('downloads.versions')}>
	{#snippet aside()}
		<Button variant="quiet" icon="history" href={resolve('/downloads/older-versions')}
			>{t('downloads.older')}</Button
		>
	{/snippet}
	<VersionList versions={versions.slice(0, 1)} {download} />
	<p class="note">{t('downloads.processor')}</p>
</PageSection>

<PageSection title={t('downloads.checksums')}>
	{#snippet aside()}
		<Button
			variant="quiet"
			icon="download"
			aria-label={t('downloads.get', { file: t('downloads.checksums') })}
			disabled={!answered || !hasChecksums(versions[0])}
			onclick={() => downloadChecksums(versions[0])}>{t('downloads.download')}</Button
		>
	{/snippet}
	<CheckFile {known} />
	<ul class="sums" data-testid="downloads-checksums">
		{#each appFiles as file (file.path)}
			<ItemRow name={file.name} line={about[file.path]?.hash ?? t('downloads.checksumNone')}>
				{#snippet icon()}<SystemIcon system={file.system} />{/snippet}
				{#snippet end()}
					<CopyButton
						label={t('downloads.checksumCopy', { file: file.name })}
						text={about[file.path]?.hash}
						failed={t('downloads.checksumFailed')}
					/>
				{/snippet}
			</ItemRow>
		{/each}
	</ul>
</PageSection>

<style>
	p {
		margin: 0;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.note {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
		font-weight: var(--text-weight);
	}
</style>
