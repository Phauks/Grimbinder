<script lang="ts">
	import type {
		Alignment,
		Character,
		CharacterId,
		CharacterType,
		Script
	} from '#lib/core/data/index.ts';
	import type { CharacterLookup } from '#lib/core/model/index.ts';
	import type { Snippet } from 'svelte';
	import SharedPicker from '#lib/features/characters/CharacterPicker.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { pickerGroups } from '#lib/features/grimoire/board.ts';

	/**
	 * The board's character choice in a dialog: the shared searchable picker (rows with
	 * token, name and ability), script characters first, and a switch to include characters
	 * not on the script.
	 */
	interface Props {
		open: boolean;
		title: string;
		characters: CharacterLookup;
		script: Script;
		types: readonly CharacterType[];
		/** Marked as the current choice. */
		current?: CharacterId;
		/** Hide the "not on the script" switch (Fabled and Loric are never on a script sheet). */
		alwaysAll?: boolean;
		/** Left out of the list (characters in play, for the Pit-Hag's "if not in play"). */
		exclude?: readonly CharacterId[];
		/** Listed first and marked "Recommended" (the script's Travellers). */
		recommended?: readonly CharacterId[];
		/** Listed but drawn as if not choosable, with this note; a tap still picks it. */
		faded?: (character: Character) => string | undefined;
		onPick: (id: CharacterId) => void;
		/** Offers "None" first, to take the character away (Trevor, 2026-10-17). */
		onNone?: () => void;
		/** Every token in this alignment's colours (a reborn player's Travellers). */
		alignment?: Alignment;
		/** More sections after the characters, given the search text (Add rule's special rules). */
		after?: Snippet<[string]>;
	}

	let {
		open = $bindable(),
		title,
		characters,
		script,
		types,
		current,
		alwaysAll = false,
		exclude = [],
		recommended = [],
		faded,
		onPick,
		onNone,
		alignment,
		after
	}: Props = $props();

	let showAll = $state(false);
	let query = $state('');
	const list = $derived.by(() => {
		const all = pickerGroups(characters, script, types, alwaysAll || showAll)
			.flatMap((g) => g.characters)
			.filter((c) => !exclude.includes(c.id));
		const first = all.filter((c) => recommended.includes(c.id));
		return [...first, ...all.filter((c) => !recommended.includes(c.id))];
	});
	$effect(() => {
		if (!open) query = '';
	});
</script>

<Dialog bind:open {title} size="full">
	{#if !alwaysAll}
		<div class="switch">
			<Toggle
				label="Include characters not on the script"
				checked={showAll}
				onChange={(v) => (showAll = v)}
			/>
		</div>
	{/if}
	<div class="list">
		<SharedPicker
			characters={list}
			{types}
			selected={current ? [current] : []}
			bind:query
			marker={recommended.length > 0
				? (c) => (recommended.includes(c.id) ? 'Recommended' : undefined)
				: undefined}
			{faded}
			onSelect={onPick}
			{onNone}
			{alignment}
			{after}
		/>
	</div>
</Dialog>

<style>
	.switch {
		flex: none;
		padding-bottom: var(--space-2);
	}
	.list {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
	}
</style>
