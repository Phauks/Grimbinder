<script lang="ts">
	import {
		canRemovePlace,
		placeDraft,
		withNewPlace,
		withoutPlace,
		withPlaceName,
		withPlaceRoles
	} from '#lib/core/word-games/place-edit.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import TextListField from '#lib/ui/primitives/TextListField.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import type { Designer } from '../designer.svelte.ts';
	import SlotTrack from '../table/SlotTrack.svelte';
	import SpacePanel from '../table/SpacePanel.svelte';
	import { changePlace } from './round-games.ts';

	/** The places a round may be at: tap one for its name and who may be there. */
	let { designer }: { designer: Designer } = $props();

	/** As the format reads them (`read-place.ts`). */
	const PLACES_MOST = 100;
	const NAME_MOST = 60;
	const PATH = 'game.places';

	const { places } = $derived(placeDraft(designer.gameParts));
	const change = (to: Parameters<typeof changePlace>[1]) => changePlace(designer, to);

	let chosen = $state(0);
	const at = $derived(Math.min(chosen, places.length - 1));
	const place = $derived(places[at]);

	let name = $state('');
	const isNew = $derived(
		!!name.trim() && withNewPlace(placeDraft({ places }), name.trim()).places.length > places.length
	);
	const canAdd = $derived(isNew && places.length < PLACES_MOST);
	function add() {
		if (!canAdd) return;
		change((g) => withNewPlace(g, name.trim()));
		chosen = places.length - 1;
		name = '';
	}
</script>

<BuilderRow
	label={t('round-designer.places')}
	name="places"
	path={PATH}
	wide
	onGuide={() => designer.guideTo(PATH)}
>
	<div class="places">
		<SlotTrack
			title={t('round-designer.place.count', { count: places.length })}
			count={places.length}
			picked={at}
			onPick={(i) => (chosen = i)}
			shape="names"
			testid="round-places"
		>
			{#snippet slot(i)}
				<b>{places[i]?.name}</b>
				<small>{t('round-designer.place.roles', { count: places[i]?.roles?.length ?? 0 })}</small>
			{/snippet}
		</SlotTrack>
		{#if place}
			<SpacePanel title={place.name}>
				<div class="name">
					<TextField
						label={t('round-designer.place.name')}
						value={place.name}
						maxlength={NAME_MOST}
						oninput={(v) => change((g) => withPlaceName(g, at, v))}
						testid="place-name"
					/>
					<DeleteButton
						label={t('round-designer.place.remove')}
						disabled={!canRemovePlace(placeDraft({ places }))}
						onclick={() => change((g) => withoutPlace(g, at))}
					/>
				</div>
				<TextListField
					label={t('round-designer.place.rolesThere')}
					values={place.roles ?? []}
					maxlength={NAME_MOST}
					onChange={(roles) => change((g) => withPlaceRoles(g, at, roles))}
					rowLabel={(number) => t('round-designer.place.roleAt', { number })}
					removeLabel={(number) => t('round-designer.place.removeRoleAt', { number })}
					addLabel={t('round-designer.place.addRole')}
					testid="place-roles"
				/>
			</SpacePanel>
		{/if}
		<div class="add">
			<TextField
				label={t('round-designer.place.newPlace')}
				bind:value={name}
				maxlength={NAME_MOST}
				oncommit={add}
				testid="new-place"
			/>
			<Button
				icon="add"
				disabled={!canAdd}
				aria-label={t('table-designer.addTo', { list: t('round-designer.place.newPlace') })}
				onclick={add}
			>
				{t('table-designer.add')}
			</Button>
		</div>
	</div>
</BuilderRow>

<style>
	.places {
		display: grid;
		gap: var(--space-3);
	}
	.name {
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: end;
		gap: var(--space-2);
	}
	.add {
		display: grid;
		grid-template-columns: minmax(0, 24rem) auto;
		justify-content: start;
		align-items: end;
		gap: var(--space-2);
	}
</style>
