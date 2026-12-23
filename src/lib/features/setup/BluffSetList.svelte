<!--
	Every bluff set, over the Bluffs step's characters (Trevor, 2026-12-22): the one being filled
	open, with its places, and the others on one line each, tapped to switch.
-->
<script lang="ts">
	import type { Character } from '#lib/core/data/index.ts';
	import { MAX_BLUFF_SET_NAME } from '#lib/core/engine/index.ts';
	import BluffSetTitle from '#lib/features/bluffs/BluffSetTitle.svelte';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import ClearableField from '#lib/ui/primitives/ClearableField.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { BluffSet, BluffSets } from './bluff-sets.svelte.ts';

	interface Props {
		bluffs: BluffSets;
		/** The characters chosen for the bag: one of the Demon's bluffs among them is a warning. */
		chosen: readonly string[];
	}

	let { bluffs, chosen }: Props = $props();

	/** A set's places, and one for each bluff it already holds beyond them. */
	const placesOf = (set: BluffSet) =>
		Array.from({ length: Math.max(bluffs.perSet, set.bluffs.length) }, (_, i) => i);
	const clash = (set: BluffSet, c: Character) => set.index === 0 && chosen.includes(c.id);

	let editOpen = $state(false);
	let deleteOpen = $state(false);
	let name = $state('');
	function edit(set: BluffSet) {
		name = set.name;
		editOpen = true;
	}
</script>

{#snippet picture(character: Character)}<span class="pic"
		><CharacterPiece template="icon" {character} /></span
	>{/snippet}

<div class="sets" data-testid="setup-bluffs">
	{#each bluffs.sets as set (set.index)}
		{#if set.index === bluffs.at}
			<section
				class="open"
				data-only={bluffs.sets.length === 1 || undefined}
				data-testid="setup-bluff-set"
				data-set={set.index}
				aria-labelledby="setup-bluff-set-title"
			>
				<div class="head">
					<h2 id="setup-bluff-set-title"><BluffSetTitle who={set.who} name={set.name} /></h2>
					<span class="tools">
						{#if !set.who}<IconButton
								icon="edit"
								label={t('bluffs.editSet')}
								onclick={() => edit(set)}
							/>{/if}
						<IconButton icon="add" label={t('bluffs.addSet')} onclick={() => bluffs.add()} />
						<IconButton
							icon="random"
							label={t('bluffs.random')}
							disabled={set.off}
							onclick={() => bluffs.random()}
						/>
					</span>
				</div>
				<div class="places" data-off={set.off || undefined}>
					{#each placesOf(set) as place (place)}
						{@const character = set.bluffs[place]}
						{#if character}
							<!-- eslint-disable grim/names-as-badges -- the place is the badge: icon and name on the team's colour -->
							{@const warn = clash(set, character)}
							<button
								type="button"
								class="place"
								disabled={set.off}
								aria-label={t('bluffs.takeOut', { name: character.name })}
								title={t('bluffs.takeOut', { name: character.name })}
								data-character-id={character.id}
								data-in-play={warn ? '' : undefined}
								onclick={() => bluffs.toggle(character.id)}
								>{@render picture(character)}<span class="name"
									>{#if warn}<Icon
											name="warning"
											label={t('bluffs.inPlay')}
										/>{/if}{character.name}</span
								></button
							>
							<!-- eslint-enable grim/names-as-badges -->
						{:else}<span class="place none"><NoneState inline /></span>{/if}
					{/each}
				</div>
			</section>
		{:else}
			<button
				type="button"
				class="line"
				data-testid="setup-bluff-set"
				data-set={set.index}
				onclick={() => (bluffs.at = set.index)}
				><span class="line-title"><BluffSetTitle who={set.who} name={set.name} /></span>
				{#if !set.off}<span class="pics"
						>{#each placesOf(set) as place (place)}{@const character =
								set.bluffs[place]}{#if character}{@render picture(character)}{:else}<span
									class="pic hole"
								></span>{/if}{/each}</span
					>{/if}</button
			>
		{/if}
	{/each}
</div>

<Dialog bind:open={editOpen} title={t('bluffs.setName')}>
	<form
		id="bluff-set-name"
		onsubmit={(event) => {
			event.preventDefault();
			bluffs.rename(bluffs.at, name);
			editOpen = false;
		}}
	>
		<ClearableField bind:value={name}>
			<input
				class="field"
				type="text"
				aria-label={t('bluffs.setName')}
				maxlength={MAX_BLUFF_SET_NAME}
				autocomplete="off"
				enterkeyhint="done"
				bind:value={name}
			/>
		</ClearableField>
		<ModalActions submit onCancel={() => (editOpen = false)}>
			{#snippet start()}<DeleteButton
					label={t('bluffs.deleteNamed', { set: bluffs.sets[bluffs.at]?.name ?? '' })}
					onclick={() => (deleteOpen = true)}
				/>{/snippet}
		</ModalActions>
	</form>
</Dialog>
<ConfirmDialog
	bind:open={deleteOpen}
	title={t('bluffs.deleteConfirm')}
	danger
	onConfirm={() => {
		bluffs.remove(bluffs.at);
		editOpen = false;
	}}
/>

<style>
	.sets,
	.open {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
	}
	.open:not([data-only]) {
		padding: var(--space-1) var(--space-2) var(--space-2);
		border-radius: var(--radius-md);
		box-shadow: inset 0 0 0 2px var(--focus);
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
	}
	h2,
	.line-title {
		display: flex;
		flex: 1;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
		margin: 0;
		color: var(--heading);
		font-family: var(--font-heading);
		font-weight: 700;
	}
	h2 {
		font-size: var(--section-title-size);
	}
	.tools {
		display: flex;
		gap: var(--space-1);
	}
	.tools :global(.icon-button) {
		background: var(--surface-raised);
		box-shadow: var(--button-ring);
	}
	.line {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
		padding: 0 var(--space-2);
		border: 0;
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		box-shadow: var(--button-ring);
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.pics {
		display: inline-flex;
		flex: none;
		gap: var(--space-1);
	}
	.places {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-2);
	}
	.places[data-off] {
		opacity: 0.45;
	}
	/* A picture over its name on a phone, beside it where there is room: one height either way,
	   filled or not, so choosing moves nothing. */
	.place {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: calc(0.15 * var(--u));
		min-width: 0;
		height: calc(4.6 * var(--u));
		padding: var(--space-1);
		border: 0;
		border-radius: var(--radius-md);
		background: var(--good);
		forced-color-adjust: none;
		box-shadow: var(--button-ring);
		color: var(--on-good);
		font: 600 0.85rem/1.15 var(--font-control);
		cursor: pointer;
	}
	.place.none {
		background: none;
		box-shadow: none;
		outline: 1px dashed var(--border);
		outline-offset: -1px;
		color: var(--on-surface-muted);
		cursor: default;
	}
	.name {
		display: inline-flex;
		align-items: center;
		gap: 0.25em;
		max-width: 100%;
		overflow: hidden;
		text-align: center;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.pic {
		--pic: calc(2.2 * var(--u));
		display: grid;
		flex: none;
		place-items: center;
		width: var(--pic);
		height: var(--pic);
		overflow: hidden;
		border-radius: var(--radius-full);
		background: var(--token-face);
	}
	.pics .pic {
		--pic: calc(1.9 * var(--u));
	}
	.pic :global(img) {
		width: 80%;
		height: 80%;
	}
	.hole {
		outline: 1px dashed var(--border);
		outline-offset: -1px;
		background: none;
	}
	.field {
		width: 100%;
		min-height: var(--tap-target);
	}
	form {
		display: grid;
		gap: var(--space-3);
	}
	@media (min-width: 40rem) {
		.place {
			flex-direction: row;
			gap: var(--space-2);
			height: calc(3.25 * var(--u));
			font-size: 0.95rem;
		}
	}
</style>
