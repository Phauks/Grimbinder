<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import { OLDEST } from './oldest.ts';
	import SystemIcon, { type Platform } from './SystemIcon.svelte';

	/**
	 * The oldest browser for the web app and the oldest system for the desktop app, apart, as an
	 * older system with a new enough browser can run the web app (Trevor, 2026-12-27).
	 */
	const orNewer = (version: string | number) => t('downloads.orNewer', { version });
	interface Row {
		system: Platform;
		name: string;
		from: string;
		calls?: string;
	}
	/** Edge is built on Chromium and numbered with it, so the three need the same version. */
	const chromium = {
		from: orNewer(OLDEST.chrome),
		calls: t('downloads.forCalls', { version: OLDEST.chromeCalls })
	};
	const browsers: Row[] = [
		{ system: 'chrome', name: t('downloads.chrome'), ...chromium },
		{ system: 'edge', name: t('downloads.edge'), ...chromium },
		{ system: 'chromium', name: t('downloads.chromium'), ...chromium },
		{ system: 'firefox', name: t('downloads.firefox'), from: orNewer(OLDEST.firefox) },
		{ system: 'safari', name: t('downloads.safari'), from: orNewer(OLDEST.safari) },
		{ system: 'ios', name: t('downloads.ios'), from: orNewer(`iOS ${OLDEST.safari}`) },
		{ system: 'android', name: t('downloads.android'), from: orNewer(OLDEST.android) }
	];
	const systems: Row[] = [
		{ system: 'windows', name: t('downloads.windows'), from: orNewer(OLDEST.windows) },
		{ system: 'mac', name: t('downloads.macName'), from: orNewer(`macOS ${OLDEST.mac}`) },
		{
			system: 'linux',
			name: t('downloads.linuxShort'),
			from: orNewer(t('downloads.linuxFrom', { ubuntu: OLDEST.ubuntu, debian: OLDEST.debian }))
		}
	];
</script>

{#snippet list(rows: Row[])}
	<dl>
		{#each rows as { system, name, from, calls } (system)}
			<div class="row">
				<dt><SystemIcon {system} />{name}</dt>
				<dd>
					{from}
					{#if calls}<span class="note">{calls}</span>{/if}
				</dd>
			</div>
		{/each}
	</dl>
{/snippet}

<PageSection title={t('downloads.systems')}>
	<div class="sides" data-testid="downloads-systems">
		<div>
			<h3>{t('downloads.web')}</h3>
			{@render list(browsers)}
		</div>
		<div>
			<h3>{t('downloads.desktop')}</h3>
			{@render list(systems)}
		</div>
	</div>
</PageSection>

<style>
	.sides {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
		gap: var(--space-4) var(--space-5);
	}
	h3 {
		margin: 0 0 var(--space-1);
		font-size: 1.1rem;
	}
	dl {
		margin: 0;
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding-block: var(--space-2);
	}
	.row + .row {
		border-top: 1px solid var(--row-line); /* px-ok: a hairline, as the table above has */
	}
	dt {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	dd {
		margin: 0;
		text-align: end;
		font-weight: var(--text-weight);
	}
	.note {
		display: block;
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
</style>
