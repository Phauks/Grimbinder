<script lang="ts">
	import { updateOf, versionLabel } from '#lib/core/workshop/workshop-version.ts';
	import type { WorkshopVersion } from '#lib/core/workshop/workshop.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';

	/**
	 * Versions of a Workshop item with their dates and what's new in each, newest first: its
	 * page's Versions tab, and what Update asks about.
	 */
	interface Props {
		versions: readonly WorkshopVersion[];
		testid: string;
		/**
		 * The version everyone gets, marked as the latest; then each also shows who published it
		 * and, while its file is kept, its checksum.
		 */
		latest?: number;
		/** Releases a beta version to everyone, for whoever works on the item. */
		onRelease?: (version: number) => void;
	}
	let { versions, testid, latest, onRelease }: Props = $props();
	const full = $derived(latest !== undefined);
</script>

<ol class="rows" data-testid={testid}>
	{#each versions as version, i (version.version)}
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
			{#if onRelease && version.beta && version.kept && version.version > (latest ?? 0)}
				<span class="release">
					<Button icon="check" onclick={() => onRelease(version.version)}
						>{t('workshop.release')}</Button
					>
				</span>
			{/if}
			{#if full && version.checksum}
				<span class="muted checksum" data-testid="workshop-checksum">
					{t('workshop.checksum')}
					<code>{version.checksum.replace(/^sha256-/, '')}</code>
				</span>
			{/if}
		</li>
	{/each}
</ol>

<style>
	.rows {
		list-style: none;
		margin: 0 0 var(--space-2);
		padding: 0;
		display: grid;
	}
	.version {
		display: grid;
		grid-template-columns: auto 1fr;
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
	.checksum {
		grid-column: 1 / -1;
	}
	.release {
		padding-block: var(--space-2);
	}
	.checksum code {
		font-family: var(--font-code);
		font-size: 0.85em;
		overflow-wrap: anywhere;
	}
</style>
