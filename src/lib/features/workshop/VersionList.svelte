<script lang="ts">
	import { updateOf, versionLabel } from '#lib/core/workshop/workshop-version.ts';
	import type { WorkshopVersion } from '#lib/core/workshop/workshop.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CompareDialog from './CompareDialog.svelte';

	/**
	 * Versions of a Workshop item with their dates and what's new in each, newest first: its
	 * page's Versions tab, with each one's files, and what Update asks about.
	 */
	interface Props {
		versions: readonly WorkshopVersion[];
		testid: string;
		/**
		 * The version everyone gets, marked as the latest; then each also shows who published it.
		 */
		latest?: number;
		/** Releases a beta version to everyone, for whoever works on the item. */
		onRelease?: (version: number) => void;
		/** The item's id: each version then compares with the one before it. */
		compare?: string;
		/** Opens a version's files, while they are kept (Trevor, 2026-12-28: one with Versions). */
		onFiles?: (version: number) => void;
		/** A hidden item shows no files. */
		hidden?: boolean;
	}
	let { versions, testid, latest, onRelease, compare, onFiles, hidden }: Props = $props();
	const full = $derived(latest !== undefined);

	/** The two versions being compared, while they are. */
	let comparing = $state<{ from: number; to: number }>();
	let open = $state(false);
	/** The newest version before `at` in the list whose file is still kept. */
	const keptBefore = (at: number) => versions.slice(at + 1).find((v) => v.kept)?.version;
</script>

<ol class="rows" data-testid={testid}>
	{#each versions as version, i (version.version)}
		{@const previous = version.kept ? keptBefore(i) : undefined}
		<li class="version">
			<span class="vname">
				{t('workshop.versionName', { version: versionLabel(version.version) })}
				{#if version.beta}<span class="mark">{t('workshop.beta')}</span
					>{:else if version.version === latest}<span class="mark">{t('workshop.latest')}</span
					>{/if}
			</span>
			<span class="muted"
				>{intl.date(version.at, { dateStyle: 'medium' })}{full && version.by
					? ` · ${version.by}`
					: ''}</span
			>
			{#if full && i < versions.length - 1}<span class="notes muted"
					>{t(`workshop.update.${updateOf(version.version)}`)}</span
				>{/if}
			<span class="notes">{version.notes}</span>
			{#if onFiles || (compare && previous !== undefined)}
				<span class="acts">
					{#if compare && previous !== undefined}
						<Button
							variant="quiet"
							icon="changes"
							onclick={() => {
								comparing = { from: previous, to: version.version };
								open = true;
							}}>{t('workshop.compare')}</Button
						>
					{/if}
					{#if onFiles}
						<Button
							variant="quiet"
							icon="open"
							disabled={!version.kept || hidden}
							aria-label={t('workshop.files.open', { version: versionLabel(version.version) })}
							onclick={() => onFiles(version.version)}>{t('workshop.files.view')}</Button
						>
					{/if}
				</span>
			{/if}
			{#if onRelease && version.beta && version.kept && version.version > (latest ?? 0)}
				<span class="release">
					<Button icon="check" onclick={() => onRelease(version.version)}
						>{t('workshop.release')}</Button
					>
				</span>
			{/if}
		</li>
	{/each}
</ol>

{#if compare && comparing && open}
	<CompareDialog bind:open id={compare} {versions} from={comparing.from} to={comparing.to} />
{/if}

<style>
	.rows {
		list-style: none;
		margin: 0 0 var(--space-2);
		padding: 0;
		display: grid;
	}
	.version {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		column-gap: var(--space-3);
		padding-block: var(--space-2);
		border-bottom: var(--card-border);
	}
	.vname {
		color: var(--heading);
		letter-spacing: 0.04em;
		display: inline-flex;
		gap: var(--space-2);
		align-items: center;
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
	.mark {
		padding: 0 0.5em;
		border-radius: var(--radius-full);
		border: var(--card-border);
		border-color: var(--accent);
		color: var(--on-surface);
		font-size: 0.8em;
		letter-spacing: 0;
	}
	.notes,
	.release,
	.acts {
		grid-column: 1 / -1;
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		padding-block-start: var(--space-2);
	}
	/* Where there is room, they sit at the end of the version's own lines. */
	@media (min-width: 40rem) {
		.acts {
			grid-column: 3;
			grid-row: 1 / span 2;
			justify-content: flex-end;
			align-self: center;
			padding: 0;
		}
	}
	.release {
		padding-block: var(--space-2);
	}
</style>
