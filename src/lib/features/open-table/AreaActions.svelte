<script lang="ts">
	import type { TableAct } from '#lib/core/open-table/acts.ts';
	import {
		isIn,
		mayChangeArea,
		seersWith,
		seesInto,
		type HiddenArea
	} from '#lib/core/open-table/hidden-areas.ts';
	import { KNOWN, isAreaKnown } from '#lib/core/open-table/known.ts';
	import type { LobbyPerson } from '#lib/core/sync/room-lobby.ts';
	import { roomImagePath } from '#lib/core/sync/room-images.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import AvatarFace from '#lib/ui/seating/AvatarFace.svelte';
	import type { TableLink } from './table-link.svelte.ts';

	/**
	 * The chosen hidden area of the open table: who sees into it, what the others can tell of what
	 * is in there, and its bin. It is in the pane beside a wide table, and in a sheet on a phone,
	 * whose title names it already (`titled`). Someone who may not change it sees how it is set.
	 */
	interface Props {
		area: HiddenArea;
		table: TableLink;
		people: readonly LobbyPerson[];
		member: string;
		code: string | undefined;
		titled?: boolean;
		disabled: boolean;
		onact: (act: TableAct) => void;
	}
	let { area, table, people, member, code, titled = false, disabled, onact }: Props = $props();

	const id = $derived(area.id);
	const everyone = $derived(people.map((person) => person.id));
	const off = $derived(disabled || !mayChangeArea(area, member, everyone, table.seating));
	/** How many pieces are in it, as far as this person can tell. */
	const count = $derived(
		seesInto(area, member, table.seating)
			? [...(table.pieces?.values() ?? [])].filter((piece) => isIn(piece, area)).length
			: table.areas[id]?.count
	);
	let removing = $state(false);
	function remove() {
		if (count === 0) onact({ do: 'area-remove', id });
		else removing = true;
	}
</script>

<div class="area" data-testid="area-actions">
	<div class="top">
		<div class="about">
			{#if !titled}<h2>{t('open-table.area')}</h2>{/if}
			<p>
				{count === undefined
					? t('open-table.areaUnknown')
					: count
						? t('open-table.areaHolds', { count })
						: t('open-table.areaEmpty')}
			</p>
		</div>
		<DeleteButton label={t('open-table.remove')} disabled={off} onclick={remove} />
	</div>
	<section>
		<h3>{t('open-table.areaSeers')}</h3>
		<ul>
			{#each people as { id: who, name, avatar, picture } (who)}
				<li>
					<span class="face"
						><AvatarFace
							avatar={avatar ?? 'initials'}
							{name}
							picture={picture && code ? roomImagePath(code, picture) : undefined}
						/></span
					>
					<div class="toggle">
						<Toggle
							label={who === member ? t('open-table.areaYou', { name }) : name}
							checked={seesInto(area, who, table.seating)}
							disabled={off}
							fromRoom
							onChange={(sees) =>
								onact({
									do: 'area-show',
									id,
									people: seersWith(area, { member: who, sees }, everyone, table.seating)
								})}
						/>
					</div>
				</li>
			{/each}
		</ul>
	</section>
	<Select
		label={t('open-table.known')}
		value={area.known ?? 'nothing'}
		options={KNOWN.filter(isAreaKnown).map((value) => ({
			value,
			label: t(`open-table.known.${value}`)
		}))}
		disabled={off}
		fromRoom
		onChange={(known) => onact({ do: 'area-tell', id, known })}
		testid="area-known"
	/>
</div>
<ConfirmDialog
	bind:open={removing}
	title={t('open-table.areaRemoveTitle')}
	description={t('open-table.areaRemoveText')}
	danger
	onConfirm={() => onact({ do: 'area-remove', id })}
/>

<style>
	.area {
		display: grid;
		gap: var(--space-4);
	}
	.top {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}
	.about {
		flex: 1;
		min-width: 0;
	}
	h2,
	h3,
	p {
		margin: 0;
	}
	h2 {
		font-size: var(--section-title-size);
	}
	h3 {
		font-size: 1rem;
	}
	p {
		color: var(--on-surface-muted);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}
	.toggle {
		flex: 1;
		min-width: 0;
	}
	.face {
		flex: none;
		width: 2rem;
		aspect-ratio: 1;
		border-radius: 50%;
		background: var(--surface-raised);
		box-shadow: var(--button-ring);
		container-type: size;
	}
</style>
