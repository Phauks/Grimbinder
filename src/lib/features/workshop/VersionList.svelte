<script lang="ts">
	import type { WorkshopVersion } from '#lib/core/workshop/workshop.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * Versions of a Workshop item with their dates and what's new in each, newest first: its
	 * page's Versions tab, and what Update asks about.
	 */
	interface Props {
		versions: readonly WorkshopVersion[];
		testid: string;
		/** Marks the first as the latest, and shows who published each and each kept one's checksum. */
		full?: boolean;
	}
	let { versions, testid, full = false }: Props = $props();
</script>

<ol class="rows" data-testid={testid}>
	{#each versions as version, index (version.version)}
		<li class="version">
			<span class="vname">
				{t('workshop.versionName', { version: version.version })}
				{#if full && index === 0}<span class="latest">{t('workshop.latest')}</span>{/if}
			</span>
			<span class="muted"
				>{intl.date(version.at, { dateStyle: 'medium' })}{full && version.by
					? ` · ${version.by}`
					: ''}</span
			>
			<span class="notes">{version.notes}</span>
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
	.latest {
		padding: 0 0.5em;
		border-radius: var(--radius-full);
		border: var(--card-border);
		border-color: var(--accent);
		color: var(--on-surface);
		font-size: 0.8em;
		letter-spacing: 0;
	}
	.notes,
	.checksum {
		grid-column: 1 / -1;
	}
	.checksum code {
		font-family: var(--font-code);
		font-size: 0.85em;
		overflow-wrap: anywhere;
	}
</style>
