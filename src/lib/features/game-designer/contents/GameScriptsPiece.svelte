<script lang="ts">
	import { copiedEntry, copyable, readSource } from '#lib/core/modes/game-copy.ts';
	import { freeId, type GameScript } from '#lib/core/modes/index.ts';
	import type { CharacterId } from '#lib/core/data/index.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import LibraryBrowser from '#lib/features/library/LibraryBrowser.svelte';
	import PreviewToggle from '#lib/features/library/PreviewToggle.svelte';
	import type { ScriptRow } from '#lib/features/library/ScriptPane.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import type { PieceProps } from '../designer-pieces.ts';
	import ContentCard from './ContentCard.svelte';
	import GameScriptDialog from './GameScriptDialog.svelte';

	/**
	 * The scripts a game comes with, which New game lists under it: each made here from the game's
	 * characters, or taken from the Library with the characters the game doesn't have yet.
	 */
	let { designer, section }: PieceProps = $props();

	const byId = $derived(new Map(designer.cast.map((c) => [c.id, c])));

	let editorOpen = $state(false);
	let editing = $state.raw<GameScript>();
	let libraryOpen = $state(false);
	let browser = $state<LibraryBrowser>();
	let removing = $state.raw<GameScript>();
	let removeOpen = $state(false);

	function edit(script?: GameScript) {
		editing = script;
		editorOpen = true;
	}

	const ids = () => designer.scripts.map((s) => s.id);

	function save(fields: Omit<GameScript, 'id'>) {
		const was = editing;
		designer.setContents(
			'scripts',
			was
				? designer.scripts.map((s) => (s.id === was.id ? { ...fields, id: was.id } : s))
				: [...designer.scripts, { ...fields, id: freeId(fields.name, ids()) }]
		);
	}

	/** A Library script: its characters the game lacks join it, and the script lists them all. */
	function take(row: ScriptRow) {
		if (!designer.data) return;
		const { json } = row.shareable;
		const read = readSource(json, designer.data);
		libraryOpen = false;
		if (!read) return;
		const sources = copyable(read.characters, designer.types);
		if (!sources.length) return;
		const held = designer.characters.map((c) => c.id);
		const cards = designer.cards.map((c) => c.id);
		designer.setContents('characters', [
			...designer.characters,
			...sources
				.filter((s) => !held.includes(s.character.id))
				.map((s) => copiedEntry(s, designer.types, cards))
		]);
		const name = row.listing.row.name || read.name || t('common.none');
		designer.setContents('scripts', [
			...designer.scripts,
			{
				id: freeId(name, ids()),
				name,
				...(read.author ? { author: read.author } : {}),
				characters: sources.map((s): CharacterId => s.character.id)
			}
		]);
	}
</script>

<ContentCard
	none={{ icon: 'script', text: t('none.scripts') }}
	title={section.label}
	count={designer.scripts.length}
	path="scripts"
	testid="designer-scripts"
>
	{#snippet buttons()}
		<Button
			variant="field"
			icon="library"
			data-testid="scripts-library"
			onclick={() => (libraryOpen = true)}>{t('modes.contents.library')}</Button
		>
		<Button
			variant="field"
			icon="add"
			data-testid="scripts-new"
			disabled={designer.cast.length === 0}
			onclick={() => edit()}>{t('modes.contents.new')}</Button
		>
	{/snippet}
	<ul class="scripts">
		{#each designer.scripts as script, i (i)}
			<li class="script" data-testid="game-script">
				<div class="top">
					<span class="name">{script.name || t('common.none')}</span>
					<span class="size"
						>{[script.author, t('modes.contents.scriptSize', { count: script.characters.length })]
							.filter(Boolean)
							.join(' · ')}</span
					>
				</div>
				<div class="tools">
					<IconButton
						icon="edit"
						label={t('modes.contents.edit', { name: script.name })}
						onclick={() => edit(script)}
					/>
					<DeleteButton
						label={t('modes.contents.remove', { name: script.name })}
						onclick={() => {
							removing = script;
							removeOpen = true;
						}}
					/>
				</div>
				<div class="faces">
					{#each script.characters as id (id)}
						<span class="face"
							><CharacterPiece template="icon" character={byId.get(id)} characterId={id} /></span
						>
					{/each}
				</div>
			</li>
		{/each}
	</ul>
</ContentCard>

<GameScriptDialog bind:open={editorOpen} {designer} script={editing} onSave={save} />

<Dialog bind:open={libraryOpen} title={t('modes.contents.library')} size="max">
	{#snippet headActions()}<PreviewToggle {browser} />{/snippet}
	<LibraryBrowser
		bind:this={browser}
		kind="script"
		pickLabel={t('modes.contents.pickScript')}
		onpick={(pick) => pick.kind === 'script' && take(pick.script)}
	/>
</Dialog>

<ConfirmDialog
	bind:open={removeOpen}
	title={t('modes.contents.removeTitle', { name: removing?.name ?? '' })}
	danger
	onConfirm={() =>
		designer.setContents(
			'scripts',
			designer.scripts.filter((s) => s.id !== removing?.id)
		)}
>
	<p>{t('modes.contents.removeOther')}</p>
</ConfirmDialog>

<style>
	.scripts {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
		gap: var(--space-3);
	}
	.script {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-content: start;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3) var(--space-3);
		border: 1px solid var(--border); /* px-ok: hairline */
		border-radius: var(--radius-sm);
		background: var(--surface-raised);
	}
	.top {
		display: grid;
		align-content: center;
		min-width: 0;
	}
	.name {
		font-family: var(--font-heading);
		font-size: 1.1rem;
		color: var(--heading);
		overflow-wrap: anywhere;
	}
	.size {
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
	.tools {
		display: flex;
	}
	.faces {
		grid-column: 1 / -1;
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}
	.face {
		display: inline-grid;
		place-items: center;
		width: 2.2rem;
		height: 2.2rem;
		font-size: 2rem;
	}
</style>
