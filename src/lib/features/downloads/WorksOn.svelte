<script lang="ts">
	import type { ComputerSystem } from '#lib/core/protocol/app-files.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import { OLDEST } from './oldest.ts';
	import SystemIcon from './SystemIcon.svelte';

	/**
	 * The oldest browser for the web app and the oldest system for the desktop app, apart, as an
	 * older system with a new enough browser can run the web app (Trevor, 2026-12-27).
	 */
	const orNewer = (version: string | number) => t('downloads.orNewer', { version });
	const browsers = [
		{
			name: t('downloads.chromeEdge'),
			from: orNewer(OLDEST.chrome),
			calls: t('downloads.forCalls', { version: OLDEST.chromeCalls })
		},
		{ name: t('downloads.firefox'), from: orNewer(OLDEST.firefox) },
		{ name: t('downloads.safari'), from: orNewer(OLDEST.safari) },
		{ name: t('downloads.ios'), from: orNewer(`iOS ${OLDEST.safari}`) },
		{ name: t('downloads.android'), from: orNewer(OLDEST.android) }
	];
	const systems: { system: ComputerSystem; name: string; from: string }[] = [
		{ system: 'windows', name: t('downloads.windows'), from: orNewer(OLDEST.windows) },
		{ system: 'mac', name: t('downloads.macName'), from: orNewer(`macOS ${OLDEST.mac}`) },
		{
			system: 'linux',
			name: t('downloads.linuxShort'),
			from: orNewer(t('downloads.linuxFrom', { ubuntu: OLDEST.ubuntu, debian: OLDEST.debian }))
		}
	];
</script>

<PageSection title={t('downloads.worksOn')}>
	<div class="sides" data-testid="downloads-works-on">
		<div>
			<h3>{t('downloads.web')}</h3>
			<dl>
				{#each browsers as { name, from, calls } (name)}
					<div class="row">
						<dt>{name}</dt>
						<dd>
							{from}
							{#if calls}<span class="note">{calls}</span>{/if}
						</dd>
					</div>
				{/each}
			</dl>
		</div>
		<div>
			<h3>{t('downloads.desktop')}</h3>
			<dl>
				{#each systems as { system, name, from } (system)}
					<div class="row">
						<dt><SystemIcon {system} />{name}</dt>
						<dd>{from}</dd>
					</div>
				{/each}
			</dl>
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
