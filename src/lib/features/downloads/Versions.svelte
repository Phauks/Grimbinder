<script lang="ts">
	import { APP_NAME, BRAND } from '#lib/core/brand.ts';
	import { PROGRAM_VERSION } from '#lib/core/sync/call-host.ts';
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

	/**
	 * Every installer we keep, a row for each version, and the newest ones' checksums. On the page
	 * itself (Trevor, 2026-12-26: "No popup modal for versions, should be built into the page").
	 */
	interface Props {
		appFiles: Kept[];
		programs: Kept[];
		past: PastVersion[];
		about: Record<string, Installer>;
		download: (file: Kept) => Promise<void>;
	}
	let { appFiles, programs, past, about, download }: Props = $props();

	const hostName = `${BRAND.shortName} Host`;
	const words = (key: MessageKey): string => (t as (key: MessageKey) => string)(key);
	const day = $derived(new Intl.DateTimeFormat(locale.current, { dateStyle: 'medium' }));
	const sized = (files: Kept[]) =>
		files.map((file) => ({ ...file, size: about[file.path]?.size, hash: about[file.path]?.hash }));
	const products = $derived([
		{
			title: APP_NAME,
			files: appFiles,
			versions: [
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
			]
		},
		{
			title: hostName,
			files: programs,
			versions: [{ version: PROGRAM_VERSION, when: t('downloads.newest'), files: sized(programs) }]
		}
	]);
	/** Every version's files, for a download to be checked against. */
	const known = $derived(
		products.flatMap(({ title, versions }): Known[] =>
			versions.flatMap(({ version, files }) =>
				files.map(({ name, size, hash }) => ({
					name: [title, version, name].filter(Boolean).join(' · '),
					size,
					hash
				}))
			)
		)
	);
</script>

<PageSection title={t('downloads.versions')}>
	{#each products as { title, versions } (title)}
		<h3>{title}</h3>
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
								icon={file.system}
								aria-label={t('downloads.get', { file: file.name })}
								onclick={() => void download(file)}
								><span class="file"
									>{words(file.short)}<span class="note"
										>{[file.size && megabytes(file.size), words(file.file)]
											.filter(Boolean)
											.join(' · ')}</span
									></span
								></Button
							>
						{/each}
					</div>
				</li>
			{/each}
		</ul>
	{/each}
	<p class="note">{t('downloads.processor')}</p>
</PageSection>

<PageSection title={t('downloads.checksums')}>
	<CheckFile {known} />
	<ul class="sums" data-testid="downloads-checksums">
		{#each products as { title, files } (title)}
			{#each files as file (file.path)}
				<ItemRow
					icon={file.system}
					name="{title} · {file.name}"
					line={about[file.path]?.hash ?? t('downloads.checksumNone')}
				>
					{#snippet end()}
						<CopyButton
							label={t('downloads.checksumCopy', { file: file.name })}
							text={about[file.path]?.hash}
							failed={t('downloads.checksumFailed')}
						/>
					{/snippet}
				</ItemRow>
			{/each}
		{/each}
	</ul>
</PageSection>

<style>
	h3,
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
	.file {
		display: grid;
	}
	.file {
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
