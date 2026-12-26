<script lang="ts">
	import type { Character, CharacterId, CharacterType } from '#lib/core/data/index.ts';
	import { ALL_RULESETS } from '#lib/core/data/ruleset/index.ts';
	import {
		copiedEntry,
		copyable,
		gameSource,
		readSource,
		typeInGame,
		type SourceCharacter
	} from '#lib/core/modes/game-copy.ts';
	import { gameScriptJson } from '#lib/core/modes/index.ts';
	import { savedCharacters } from '#lib/features/character-builder/stores.svelte.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import CharacterPicker from '#lib/features/characters/CharacterPicker.svelte';
	import { customGames } from '#lib/features/modes/custom-games.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import type { Designer } from '../designer.svelte.ts';

	/**
	 * Adding characters to a game of one's own (Trevor, 2026-12-18: "load in characters into a
	 * game"): from a game the app plays, another of one's own, the Library's saved characters or
	 * a file. A tick is a character the game holds, so a tap adds one or takes it out again. Each
	 * shows under the type it takes in this game.
	 */
	interface Props {
		open: boolean;
		designer: Designer;
		/** Opens the Character builder on a new character. */
		onNew: () => void;
		/** Asks before taking out a character that was changed since it was added. */
		onRemove: (character: Character) => void;
	}
	let { open = $bindable(), designer, onNew, onRemove }: Props = $props();

	const LIBRARY = 'library';
	const FILE = 'file';
	const OWN = 'own:';

	let from = $state<string>(ALL_RULESETS[0].id);
	let loaded = $state.raw<{ name: string; characters: SourceCharacter[] }>();
	let problem = $state('');
	let fileInput = $state<HTMLInputElement>();

	const ownGames = $derived(
		customGames.playable.filter((g) => g.id !== designer.file.id && g.characters?.length)
	);
	const options = $derived([
		...ALL_RULESETS.map((r) => ({ value: r.id, label: r.name })),
		...ownGames.map((g) => ({ value: `${OWN}${g.id}`, label: g.name })),
		{ value: LIBRARY, label: t('modes.contents.yourLibrary') },
		...(loaded ? [{ value: FILE, label: loaded.name }] : [])
	]);

	const sources = $derived.by((): SourceCharacter[] => {
		const data = designer.data;
		if (!open || !data) return [];
		if (from === FILE) return loaded?.characters ?? [];
		if (from === LIBRARY)
			return savedCharacters.list.flatMap((saved) => {
				const json = saved.game
					? [{ id: '_meta', name: '', ruleset: saved.game }, saved.entry]
					: [saved.entry];
				return readSource(json, data)?.characters ?? [];
			});
		if (from.startsWith(OWN)) {
			const game = ownGames.find((g) => `${OWN}${g.id}` === from);
			const all = game?.characters?.map((c) => c.id as CharacterId);
			if (!game || !all) return [];
			return (
				readSource(gameScriptJson(game, { id: 'all', name: game.name, characters: all }), data)
					?.characters ?? []
			);
		}
		return gameSource(from, data);
	});
	/** Two sources may use one id, such as two saved characters: the first is offered. */
	const offered = $derived(
		copyable(sources, designer.types).filter(
			(s, i, all) => all.findIndex((o) => o.character.id === s.character.id) === i
		)
	);
	const characters = $derived(
		offered.map((s) => ({
			...s.character,
			type: typeInGame(s.character.type, s.alignment, designer.types)
		}))
	);
	const types = $derived.by((): CharacterType[] => {
		const found = [...designer.types.map((type) => type.id), ...characters.map((c) => c.type)];
		return found.filter((type, i) => found.indexOf(type) === i);
	});
	const held = $derived(designer.characters.map((c) => c.id as CharacterId));

	function toggle(id: CharacterId) {
		const source = offered.find((s) => s.character.id === id);
		if (!source) return;
		const entry = copiedEntry(source, designer.types);
		const has = designer.characters.find((c) => c.id === id);
		if (!has) designer.putCharacter(entry);
		else if (JSON.stringify(has) === JSON.stringify(entry)) designer.removeCharacter(id);
		else onRemove(source.character);
	}

	async function load(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		problem = '';
		// A file can be chosen before the official characters have loaded.
		const data = designer.data ?? (await loadOfficialData());
		let json: unknown;
		try {
			json = JSON.parse(await file.text());
		} catch {
			// Not JSON: said the same way as JSON with no characters in it.
			json = undefined;
		}
		const read = json === undefined ? undefined : readSource(json, data, designer.ownRuleset);
		if (!read) {
			problem = t('modes.contents.badFile');
			return;
		}
		loaded = { name: read.name || file.name, characters: read.characters };
		from = FILE;
	}
</script>

<Dialog bind:open title={t('modes.contents.addCharacters')} size="full">
	<div class="source" data-testid="add-characters">
		<div class="from">
			<Select
				label={t('modes.contents.from')}
				value={from}
				{options}
				onChange={(value) => (from = value)}
				testid="characters-from"
			/>
		</div>
		<Button variant="field" icon="buildCharacter" onclick={onNew} data-testid="characters-new"
			>{t('modes.contents.newCharacter')}</Button
		>
		<Button variant="field" icon="open" onclick={() => fileInput?.click()}
			>{t('modes.contents.loadFile')}</Button
		>
	</div>
	<!-- Always in place, so a file that can't be read moves nothing. -->
	<p class="problem" role="status">{problem}</p>
	<CharacterPicker {characters} {types} mode="multi" selected={held} onSelect={toggle} counts />
	<input
		bind:this={fileInput}
		class="file"
		type="file"
		accept=".json,application/json"
		aria-label={t('modes.contents.file')}
		data-testid="characters-file"
		onchange={load}
	/>
</Dialog>

<style>
	.source {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--space-2);
	}
	.from {
		flex: 1 1 14rem;
		min-width: 0;
	}
	.problem {
		min-height: 1.5em;
		margin: 0;
		color: var(--evil-text);
	}
	.file {
		position: absolute;
		width: 1px; /* px-ok: visually hidden */
		height: 1px; /* px-ok: visually hidden */
		opacity: 0;
		pointer-events: none;
	}
</style>
