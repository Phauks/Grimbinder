<script lang="ts">
	import type { MessageKey } from '#lib/i18n/catalog.ts';
	import { locale, t } from '#lib/i18n/locale.svelte.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import type { Installer } from '#lib/ui/installer.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CopyButton from '#lib/ui/share/CopyButton.svelte';
	import CheckFile from './CheckFile.svelte';
	import type { Kept, Known, PastVersion } from './kept.ts';
	import { megabytes } from './megabytes.ts';
	import SystemIcon from './SystemIcon.svelte';

	/**
	 * Every installer we keep, a row for each version, and the newest ones' checksums. On the page
	 * itself (Trevor, 2026-12-26: "No popup modal for versions, should be built into the page").
	 */
	interface Props {
		appFiles: Kept[];
		past: PastVersion[];
		about: Record<string, Installer>;
		download: (file: Kept) => Promise<void>;
	}
	let { appFiles, past, about, download }: Props = $props();

	const words = (key: MessageKey): string => (t as (key: MessageKey) => string)(key);
	const day = $derived(new Intl.DateTimeFormat(locale.current, { dateStyle: 'medium' }));
	const sized = (files: Kept[]) =>
		files.map((file) => ({ ...file, size: about[file.path]?.size, hash: about[file.path]?.hash }));
	const versions = $derived([
		{
			version: about[appFiles[0].path]?.version,
			when: t('downloads.newest'),
			files: sized(appFiles)
		},
		...past.map(({ version, at, files }) => ({
			version,
			when: day.format(new Date(at)),
			files
		}))
	]);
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
	<ul data-testid="downloads-versions">
		{#each versions as { version, when, files }, i (i)}
			<li class="version">
				<div>
					<strong>{version ?? when}</strong>
					{#if version}<span class="note">{when}</span>{/if}
				</div>
				<div class="files">
					{#each files as file (file.path)}
						<Button
							variant="quiet"
							aria-label={t('downloads.get', { file: file.name })}
							onclick={() => void download(file)}
							><span class="file"
								><SystemIcon system={file.system} /><span
									>{words(file.short)}<span class="note"
										>{[file.size && megabytes(file.size), words(file.file)]
											.filter(Boolean)
											.join(' · ')}</span
									></span
								></span
							></Button
						>
					{/each}
				</div>
			</li>
		{/each}
	</ul>
	<p class="note">{t('downloads.processor')}</p>
</PageSection>

<PageSection title={t('downloads.checksums')}>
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
	.version {
		display: grid;
		grid-template-columns: minmax(8rem, 1fr) 4fr;
		align-items: center;
		gap: var(--space-3);
		padding-block: var(--space-2);
	}
	.version + .version {
		border-top: 1px solid var(--row-line);
	}
	.version > div:first-child,
	.file > span {
		display: grid;
	}
	.file {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		text-align: start;
	}
	.files {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
		gap: var(--space-2);
	}
	.note {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
		font-weight: var(--text-weight);
	}
</style>
