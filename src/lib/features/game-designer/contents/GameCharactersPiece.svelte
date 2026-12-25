<script lang="ts">
	import type { Character } from '#lib/core/data/index.ts';
	import type { Json } from '#lib/core/data/validate.ts';
	import CharacterBuilderDialog from '#lib/features/character-builder/CharacterBuilderDialog.svelte';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { typePlural } from '#lib/features/reference/game-words.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import type { PieceProps } from '../designer-pieces.ts';
	import AddCharactersDialog from './AddCharactersDialog.svelte';
	import ContentCard from './ContentCard.svelte';

	/**
	 * The game's characters, by character type in the game's own order: a tap edits one in the
	 * Character builder, and Add picks more from a game, the Library or a file.
	 */
	let { designer, section }: PieceProps = $props();

	const groups = $derived.by(() => {
		const order = designer.types.map((type) => type.id as string);
		const types = [...order, ...designer.cast.map((c) => c.type as string)];
		return types
			.filter((type, i) => types.indexOf(type) === i)
			.map((type) => ({ type, list: designer.cast.filter((c) => c.type === type) }))
			.filter((group) => group.list.length > 0);
	});

	let adding = $state(false);
	let building = $state(false);
	/** The entry open in the Character builder; none for a new character. */
	let editing = $state.raw<Json>();
	let removing = $state.raw<Character>();
	let removeOpen = $state(false);

	function edit(id?: string) {
		editing = id === undefined ? undefined : designer.characters.find((c) => c.id === id);
		building = true;
	}
	function saved(entry: Json) {
		// What the builder's form has no field for stays as it was written.
		const kept = editing?.jinxes === undefined ? {} : { jinxes: editing.jinxes };
		designer.putCharacter({ ...entry, ...kept }, editing?.id ?? entry.id);
	}
	function askRemove(character: Character) {
		removing = character;
		removeOpen = true;
	}
</script>

<ContentCard
	none={{ icon: 'yourCharacter', text: t('none.characters') }}
	title={section.label}
	count={designer.cast.length}
	path="characters"
	testid="designer-characters"
>
	{#snippet buttons()}
		<Button variant="field" icon="add" onclick={() => (adding = true)} data-testid="characters-add"
			>{t('modes.contents.add')}</Button
		>
	{/snippet}
	{#each groups as group (group.type)}
		<h4>{typePlural(group.type)} <CountBadge count={group.list.length} /></h4>
		<ul class="rows">
			{#each group.list as character (character.id)}
				<li>
					<!-- eslint-disable grim/names-as-badges -- accessible names (aria-label) only -->
					<CharacterPiece
						template="row"
						{character}
						label={t('modes.contents.edit', { name: character.name })}
						onclick={() => edit(character.id)}
					/>
					<DeleteButton
						label={t('modes.contents.remove', { name: character.name })}
						onclick={() => askRemove(character)}
					/>
					<!-- eslint-enable grim/names-as-badges -->
				</li>
			{/each}
		</ul>
	{/each}
</ContentCard>

<AddCharactersDialog bind:open={adding} {designer} onNew={() => edit()} onRemove={askRemove} />

<CharacterBuilderDialog
	bind:open={building}
	entry={editing}
	onentry={saved}
	own={designer.ownRuleset
		? { ruleset: designer.ownRuleset, characters: designer.cast }
		: undefined}
/>

<!-- eslint-disable grim/names-as-badges -- the dialog's plain-text name -->
<ConfirmDialog
	bind:open={removeOpen}
	title={t('modes.contents.removeTitle', { name: removing?.name ?? '' })}
	danger
	onConfirm={() => removing && designer.removeCharacter(removing.id)}
>
	<p>{t('modes.contents.removeCharacter')}</p>
</ConfirmDialog>

<style>
	.rows {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr));
		gap: var(--space-2) var(--space-4);
	}
	li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
	}
</style>
