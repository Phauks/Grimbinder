<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { KEY_AREAS, type KeyAccess, type KeyArea } from './account-keys.ts';
	import { grantable, type Grants } from './key-grants.ts';
	import { areaName, partName } from './key-words.ts';

	interface Props {
		/** The switches, changed in place. */
		grants: Grants;
		/** Shown under Workshop when it is open: which items the key reaches. */
		workshopExtra?: Snippet;
	}

	let { grants = $bindable(), workshopExtra }: Props = $props();

	const AREAS = Object.keys(KEY_AREAS) as KeyArea[];
	let opened = $state<KeyArea[]>([]);

	function toggleOpen(area: KeyArea) {
		opened = opened.includes(area) ? opened.filter((a) => a !== area) : [...opened, area];
	}
	const ACCESSES: readonly KeyAccess[] = ['read', 'write'];
</script>

<table class="access" data-testid="key-access">
	<thead>
		<tr>
			<th scope="col">{t('apiKeys.access')}</th>
			<th scope="col">{t('apiKeys.read')}</th>
			<th scope="col">{t('apiKeys.write')}</th>
		</tr>
	</thead>
	<tbody>
		{#each AREAS as area (area)}
			{@const open = opened.includes(area)}
			<tr class="category">
				<th scope="row">
					<button
						type="button"
						class="open"
						aria-expanded={open}
						aria-label={t('apiKeys.showParts', { area: areaName(area) })}
						onclick={() => toggleOpen(area)}
					>
						<span class="caret" class:turned={open}><Icon name="expand" /></span>
						<span>
							<span class="area">{areaName(area)}</span>
							<span class="what">{t(`apiKeys.what.${area}`)}</span>
						</span>
					</button>
				</th>
				{#each ACCESSES as access (access)}
					<td>
						<Toggle
							hideLabel
							label={t(access === 'read' ? 'apiKeys.allRead' : 'apiKeys.allWrite', {
								area: areaName(area)
							})}
							checked={grants[area].all[access]}
							disabled={!grantable(area, access)}
							onChange={(on) => (grants[area].all[access] = on)}
						/>
					</td>
				{/each}
			</tr>
			{#if open}
				{#if area === 'workshop' && workshopExtra}
					<tr class="sub">
						<td class="extra" colspan="3">{@render workshopExtra()}</td>
					</tr>
				{/if}
				{#each KEY_AREAS[area] as part (part)}
					<tr class="sub">
						<th scope="row"><span class="part">{partName(area, part)}</span></th>
						{#each ACCESSES as access (access)}
							<td>
								<Toggle
									hideLabel
									label={t(access === 'read' ? 'apiKeys.partRead' : 'apiKeys.partWrite', {
										area: areaName(area),
										part: partName(area, part)
									})}
									checked={grants[area].all[access] || grants[area].parts[part][access]}
									disabled={grants[area].all[access] || !grantable(area, access)}
									onChange={(on) => (grants[area].parts[part][access] = on)}
								/>
							</td>
						{/each}
					</tr>
				{/each}
			{/if}
		{/each}
	</tbody>
</table>

<style>
	.access {
		width: 100%;
		margin-top: var(--space-3);
		border-collapse: collapse;
	}
	.access th,
	.access td {
		padding: var(--space-1) 0;
		border-top: 1px solid var(--border, rgba(255, 255, 255, 0.12)); /* px-ok: hairline */
		text-align: center;
	}
	.access thead th {
		border-top: 0;
		color: var(--on-surface-muted);
		font-weight: 600;
	}
	.access th[scope='row'],
	.access thead th:first-child {
		text-align: left;
	}
	.access td {
		width: 4.5em;
	}
	.open {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
		min-height: 2.75rem;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.caret {
		display: inline-flex;
		transform: rotate(-90deg);
		transition: transform 0.15s;
	}
	.caret.turned {
		transform: none;
	}
	.sub th,
	.sub td {
		border-top: 0;
	}
	.part {
		padding-left: calc(var(--space-2) + 1.5em);
	}
	.access td.extra {
		width: auto;
		padding-left: calc(var(--space-2) + 1.5em);
		text-align: left;
	}
	.area {
		display: block;
		font-weight: 600;
		color: var(--heading);
	}
	.what {
		display: block;
		font-weight: 400;
		color: var(--on-surface-muted);
		font-size: 0.875rem;
	}
</style>
