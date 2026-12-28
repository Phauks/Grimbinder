<script lang="ts">
	import type { MessageKey } from '#lib/i18n/catalog.ts';
	import { locale, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import type { Kept, SomeVersion } from './kept.ts';
	import { megabytes } from './megabytes.ts';
	import { downloadChecksums, hasChecksums } from './ours.ts';
	import SystemIcon from './SystemIcon.svelte';

	/** A row for each version of our own app, with a button for each of its files. */
	interface Props {
		versions: SomeVersion[];
		/** With each version's checksums among its files, where they aren't shown nearby. */
		checksums?: boolean;
		download: (file: Kept) => void;
	}
	let { versions, checksums = false, download }: Props = $props();

	const words = (key: MessageKey): string => (t as (key: MessageKey) => string)(key);
	const day = $derived(new Intl.DateTimeFormat(locale.current, { dateStyle: 'medium' }));
</script>

<ul data-testid="downloads-versions">
	{#each versions as one, i (i)}
		{@const { version, when, at, files } = one}
		<li class="version">
			<div>
				<strong>{version ?? when}</strong>
				{#if version}<span class="note">{at ? day.format(new Date(at)) : when}</span>{/if}
			</div>
			<div class="files">
				{#each files as file (file.path)}
					<Button
						variant="quiet"
						aria-label={t('downloads.get', { file: file.name })}
						onclick={() => download(file)}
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
				{#if checksums && hasChecksums(one)}
					<Button
						variant="quiet"
						aria-label={t('downloads.get', { file: t('downloads.checksums') })}
						onclick={() => downloadChecksums(one)}
						><span class="file"
							><Icon name="fileGuide" /><span
								>{t('downloads.checksums')}<span class="note">{t('downloads.txt')}</span></span
							></span
						></Button
					>
				{/if}
			</div>
		</li>
	{/each}
</ul>

<style>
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
