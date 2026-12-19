<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import SectionStack from '#lib/ui/layout/SectionStack.svelte';
	import { KEY_AREAS, type KeyAccess, type KeyArea } from './account-keys.ts';
	import { grantable, type Grants } from './key-grants.ts';
	import { areaName, partName } from './key-words.ts';

	interface Props {
		/** The switches, changed in place. */
		grants: Grants;
		/** Shown first inside Workshop: which items the key reaches. */
		workshopExtra?: Snippet;
	}

	let { grants = $bindable(), workshopExtra }: Props = $props();

	const AREAS = Object.keys(KEY_AREAS) as KeyArea[];
	const ACCESSES: readonly KeyAccess[] = ['read', 'write'];
</script>

<!-- Read and Write are columns (Trevor, 2026-12-19: "A matrix for the access"); a category's own
     switches grant it whole, and it opens to its parts, each with its own. -->
<div class="matrix" data-testid="key-access">
	<div class="columns" aria-hidden="true">
		<span>{t('api-keys.access')}</span>
		<span class="cell">{t('api-keys.read')}</span>
		<span class="cell">{t('api-keys.write')}</span>
	</div>
	<SectionStack>
		{#each AREAS as area (area)}
			<!-- Not pinned: a pinned header showed over the dialog's buttons on a phone. -->
			<Collapsible title={areaName(area)} level={3} startClosed pinned={false}>
				{#snippet label()}
					<span class="name">
						<span class="area">{areaName(area)}</span>
						<span class="what">{t(`api-keys.what.${area}`)}</span>
					</span>
				{/snippet}
				{#snippet aside()}
					<span class="switches">
						{#each ACCESSES as access (access)}
							<span class="cell">
								<Toggle
									hideLabel
									label={t(access === 'read' ? 'api-keys.allRead' : 'api-keys.allWrite', {
										area: areaName(area)
									})}
									checked={grants[area].all[access]}
									disabled={!grantable(area, access)}
									onChange={(on) => (grants[area].all[access] = on)}
								/>
							</span>
						{/each}
					</span>
				{/snippet}
				{#if area === 'workshop' && workshopExtra}
					<div class="extra">{@render workshopExtra()}</div>
				{/if}
				{#each KEY_AREAS[area] as part (part)}
					<div class="part">
						<span>{partName(area, part)}</span>
						{#each ACCESSES as access (access)}
							<span class="cell">
								<Toggle
									hideLabel
									label={t(access === 'read' ? 'api-keys.partRead' : 'api-keys.partWrite', {
										area: areaName(area),
										part: partName(area, part)
									})}
									checked={grants[area].all[access] || grants[area].parts[part][access]}
									disabled={grants[area].all[access] || !grantable(area, access)}
									onChange={(on) => (grants[area].parts[part][access] = on)}
								/>
							</span>
						{/each}
					</div>
				{/each}
			</Collapsible>
		{/each}
	</SectionStack>
</div>

<style>
	.matrix {
		margin-top: var(--space-3);
	}
	.columns,
	.part {
		display: grid;
		grid-template-columns: 1fr 4.5em 4.5em;
		align-items: center;
	}
	.columns {
		padding-bottom: var(--space-1);
		color: var(--on-surface-muted);
		font-weight: 600;
	}
	.cell {
		display: flex;
		justify-content: center;
	}
	.switches {
		display: grid;
		grid-template-columns: 4.5em 4.5em;
	}
	.name {
		display: grid;
		min-width: 0;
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
	.extra {
		padding-bottom: var(--space-2);
	}
</style>
