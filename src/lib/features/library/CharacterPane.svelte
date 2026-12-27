<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { fieldsFromEntry, previewCharacter } from '#lib/core/rules/character-builder.ts';
	import CharacterBuilderDialog from '#lib/features/character-builder/CharacterBuilderDialog.svelte';
	import type { SavedCharacter } from '#lib/features/character-builder/saved-characters.ts';
	import { savedCharacters } from '#lib/features/character-builder/stores.svelte.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import CharacterSummary from '#lib/features/characters/CharacterSummary.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { downloadJson, fileNameFor } from '#lib/ui/download.ts';
	import type { GameData } from '#lib/core/data/index.ts';
	import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
	import ChangeKind from './ChangeKind.svelte';
	import { forgetLanguages } from '#lib/features/workshop/workshop-downloads.svelte.ts';
	import PublishDialog from '#lib/features/workshop/PublishDialog.svelte';
	import { entry, languagesEntry, type ItemActions } from './item-actions.ts';
	import ItemPane from './ItemPane.svelte';
	import LabelRows from './LabelRows.svelte';
	import { itemJson } from './item-files.ts';
	import { characterKey } from './library-items.ts';

	/** A character made in the Character builder, in the Library's pane. */
	interface Props {
		open?: boolean;
		saved: SavedCharacter;
		data: GameData | undefined;
		inline: boolean;
		/** The item it became, after Change kind. */
		onchanged?: (key: string) => void;
	}

	let { open = $bindable(false), saved, data, inline, onchanged }: Props = $props();
	let changingKind = $state(false);

	const fields = $derived(fieldsFromEntry(saved.entry));
	const character = $derived(previewCharacter(fields));
	let deleting = $state(false);
	// The Character builder opens over the Library, so editing never leaves it (Trevor, 2026-10-18).
	let editing = $state(false);
	let publishing = $state(false);

	const actions = $derived<ItemActions>({
		main: entry('edit', () => (editing = true)),
		more: [
			entry('download', () =>
				downloadJson(fileNameFor(fields.name, 'character'), itemJson(characterKey(saved.savedId)))
			),
			entry('publish', () => (publishing = true)),
			languagesEntry(characterKey(saved.savedId)),
			entry('changeKind', () => (changingKind = true)),
			entry('delete', () => (deleting = true))
		]
	});

	function remove() {
		// Deleted before closing: closing unmounts this pane.
		forgetLanguages(characterKey(saved.savedId));
		savedCharacters.remove(saved.savedId);
		open = false;
	}
</script>

<ItemPane bind:open title={fields.name || t('common.none')} {inline} {actions}>
	{#snippet heading()}
		<CharacterPiece template="badge" characterId={character.id} {character} interactive={false} />
	{/snippet}
	<div class="character" data-testid="library-character">
		<CharacterSummary {character} />
		<dl>
			<LabelRows itemKey={characterKey(saved.savedId)} />
		</dl>
	</div>
</ItemPane>

<ChangeKind bind:open={changingKind} item={{ kind: 'character', saved }} {data} {onchanged} />
<CharacterBuilderDialog bind:open={editing} savedId={saved.savedId} />
{#if publishing}
	<PublishDialog
		bind:open={publishing}
		kind="character"
		itemKey={characterKey(saved.savedId)}
		file={saved.entry}
		name={fields.name}
		game={saved.game ?? MAIN_GAME.id}
	/>
{/if}

<ConfirmDialog
	bind:open={deleting}
	title={t('library.deleteCharacterConfirm')}
	danger
	onConfirm={remove}
>
	<p>
		<CharacterPiece template="badge" characterId={character.id} {character} interactive={false} />
	</p>
	<p>{t('library.deleteCharacterBody')}</p>
</ConfirmDialog>

<style>
	.character {
		display: grid;
		gap: var(--space-4);
	}
	dl {
		margin: 0;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--space-2) var(--space-3);
		align-items: center;
	}
</style>
