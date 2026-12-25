<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import SectionStack from '#lib/ui/layout/SectionStack.svelte';
	import {
		KEY_AREAS,
		type KeyAccess,
		type KeyArea,
		type KeyPart
	} from '#lib/core/protocol/account/account-keys.ts';
	import { grantable, switchHeld, switchOn, type Grants } from './key-grants.ts';
	import { areaName, partName } from './key-words.ts';

	interface Props {
		/** The switches, changed in place. */
		grants: Grants;
		/** An admin key's: the admin category's parts alone, each a row that says what it covers. */
		admin?: boolean;
	}

	let { grants = $bindable(), admin = false }: Props = $props();

	const AREAS = (Object.keys(KEY_AREAS) as KeyArea[]).filter((area) => area !== 'admin');
	const ACCESSES: readonly KeyAccess[] = ['read', 'write'];
</script>

<!-- Read and Write are columns (Trevor, 2026-12-19: "A matrix for the access"); a category's own
     switches grant it whole, and it opens to its parts, each with its own. Write includes Read,
     so Write holds the Read beside it on. -->
<div class="matrix" data-testid="key-access">
	<div class="columns" aria-hidden="true">
		<span>{t('api-keys.access')}</span>
		<span class="cell">{t('api-keys.read')}</span>
		<span class="cell">{t('api-keys.write')}</span>
	</div>
	{#if admin}
		{#each KEY_AREAS.admin as part (part)}
			{@render row('admin', part, t(`api-keys.what.admin.${part}`))}
		{/each}
	{:else}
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
										checked={switchOn(grants, area, undefined, access)}
										disabled={!grantable(area, access) ||
											switchHeld(grants, area, undefined, access)}
										onChange={(on) => (grants[area].all[access] = on)}
									/>
								</span>
							{/each}
						</span>
					{/snippet}
					{#each KEY_AREAS[area] as part (part)}{@render row(area, part)}{/each}
				</Collapsible>
			{/each}
		</SectionStack>
	{/if}
</div>

{#snippet row(area: KeyArea, part: KeyPart, what?: string)}
	<div class="part" class:described={what}>
		<span class="name">
			<span class:area={what}>{partName(area, part)}</span>
			{#if what}<span class="what">{what}</span>{/if}
		</span>
		{#each ACCESSES as access (access)}
			<span class="cell">
				<Toggle
					hideLabel
					label={t(access === 'read' ? 'api-keys.partRead' : 'api-keys.partWrite', {
						area: areaName(area),
						part: partName(area, part)
					})}
					checked={switchOn(grants, area, part, access)}
					disabled={!grantable(area, access, part) || switchHeld(grants, area, part, access)}
					onChange={(on) => (grants[area].parts[part][access] = on)}
				/>
			</span>
		{/each}
	</div>
{/snippet}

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
	.described {
		padding-block: var(--space-2);
		border-top: 1px solid var(--border); /* px-ok: hairline */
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
		font-weight: var(--text-weight);
		color: var(--on-surface-muted);
		font-size: 0.875rem;
	}
</style>
