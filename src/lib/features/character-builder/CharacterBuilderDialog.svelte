<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { GameData } from '#lib/core/data/index.ts';
	import { randomCharacterName } from '#lib/core/rules/new-character-name.ts';
	import {
		blocksSaving,
		characterEntry,
		characterProblems,
		fieldsFromEntry
	} from '#lib/core/rules/character-builder.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import CharacterForm from './CharacterForm.svelte';
	import CharacterPreview from './CharacterPreview.svelte';
	import CollectionField from './CollectionField.svelte';
	import {
		CHARACTER_DRAFT_VERSION,
		emptyCharacterDraft,
		isEmptyCharacterDraft,
		type CharacterDraft,
		type CharacterFormTab,
		type OwnGame
	} from './draft.ts';
	import type { HomebrewEntry } from '#lib/core/rules/setup/script-builder.ts';
	import type { SavedCharacter } from './saved-characters.ts';
	import { CharacterBuilderDraft, savedCharacterNames, savedCharacters } from './stores.svelte.ts';
	import { noteMoment } from '#lib/features/surveys/moments.ts';

	/**
	 * The Character builder over the page you are on (Trevor, 2026-10-18: "open that page as a
	 * modal so we don't move away"). It builds a new character, or edits a saved one, with the
	 * page's own form; Confirm saves it and hands it back, Cancel leaves everything as it was
	 * (asking first when something was changed). The page's own draft is not touched.
	 */
	interface Props {
		open?: boolean;
		/** The saved character to edit; none builds a new one. */
		savedId?: string;
		/** After Confirm, with the character as saved. */
		onsaved?: (saved: SavedCharacter) => void;
		/**
		 * A character that is not saved here to edit instead, such as a game script's own
		 * (M85): Confirm hands it back to `onentry` and saves nothing on this device.
		 */
		entry?: HomebrewEntry;
		onentry?: (entry: HomebrewEntry) => void;
		/** The form's tab to open on. */
		tab?: CharacterFormTab;
		/**
		 * The game the character is for, when it is going on a script of that game (the Script
		 * builder's, or a game's own): fixed, so the form's Game drop-down is disabled.
		 */
		game?: string;
		/**
		 * A game of one's own being designed (M136), in place of `game`: its types, in its words,
		 * and its characters to name.
		 */
		own?: OwnGame;
	}

	let {
		open = $bindable(false),
		savedId,
		onsaved,
		entry,
		onentry,
		tab = 'character',
		game,
		own
	}: Props = $props();
	let formTab = $state<CharacterFormTab>('character');

	let data = $state.raw<GameData>();
	let draft = $state.raw(new CharacterBuilderDraft(undefined, emptyCharacterDraft()));
	let startJson = $state('');
	let discardOpen = $state(false);
	let wasOpen = false;

	function start(): CharacterDraft {
		const forGame = game ? { game } : {};
		if (own) {
			const fields = entry
				? fieldsFromEntry(entry)
				: emptyCharacterDraft(own.characters.map((c) => c.name)).fields;
			const types = own.ruleset.types.map((type) => type.id);
			const team = types.includes(fields.team) ? fields.team : (types[0] ?? fields.team);
			return { version: CHARACTER_DRAFT_VERSION, fields: { ...fields, team } };
		}
		if (entry)
			return { version: CHARACTER_DRAFT_VERSION, ...forGame, fields: fieldsFromEntry(entry) };
		const saved = savedId ? savedCharacters.get(savedId) : undefined;
		if (!saved) return emptyCharacterDraft(savedCharacterNames(), game);
		return {
			version: CHARACTER_DRAFT_VERSION,
			...(saved.game ? { game: saved.game } : {}),
			fields: fieldsFromEntry(saved.entry),
			editing: saved.savedId
		};
	}

	const f = $derived(draft.current.fields);
	const problems = $derived(characterProblems(f, data));
	// As on the page, a missing name never stops saving: it gets a random name.
	const canSave = $derived(!blocksSaving(problems.filter((p) => p.kind !== 'name-missing')));
	const changed = $derived(JSON.stringify(characterEntry(f)) !== startJson);

	$effect(() => {
		if (open && !wasOpen) {
			const next = start();
			formTab = tab;
			draft = new CharacterBuilderDraft(undefined, next);
			startJson = JSON.stringify(characterEntry(next.fields));
			if (!data) {
				loadOfficialData()
					.then((d) => (data = d))
					.catch((e) => reportError(e, { area: 'character-builder' }));
			}
		}
		wasOpen = open;
	});

	/** ✕, Escape or a tap outside with something changed asks first. */
	function beforeClose(): boolean {
		if (!changed) return true;
		discardOpen = true;
		return false;
	}

	function cancel() {
		if (changed) discardOpen = true;
		else close();
	}

	function close() {
		open = false;
	}

	function save() {
		if (!canSave) return;
		if (!f.name.trim()) f.name = randomCharacterName(savedCharacterNames());
		if (onentry) {
			close();
			onentry(characterEntry(f));
			return;
		}
		const id = savedCharacters.save(f, draft.current.editing, draft.current.game);
		const saved = savedCharacters.get(id);
		close();
		if (saved) onsaved?.(saved);
	}
</script>

<Dialog
	bind:open
	title={savedId || entry ? t('character-builder.editTitle') : t('character-builder.newTitle')}
	size="max"
	pinAside={false}
	{beforeClose}
>
	<!-- The preview beside the form once there is room, as on the page; above it on a phone,
	     scrolling with it, as it is tall. -->
	{#snippet aside()}
		<ErrorBoundary area="character-builder">
			<aside class="side">
				<!-- A blank form has done nothing wrong yet. -->
				<CharacterPreview
					fields={f}
					problems={isEmptyCharacterDraft(draft.current) ? [] : problems}
				>
					{#if !entry && !onentry}<CollectionField savedId={draft.current.editing} />{/if}
				</CharacterPreview>
			</aside>
		</ErrorBoundary>
	{/snippet}
	<ErrorBoundary area="character-builder">
		<div class="builder" data-testid="character-builder-dialog">
			<!-- Afresh for each opening, so it opens on the tab asked for. -->
			{#key draft}<CharacterForm
					{draft}
					{data}
					gameFixed={game !== undefined || own !== undefined}
					{own}
					bind:tab={formTab}
				/>{/key}
		</div>
	</ErrorBoundary>
	{#snippet actions()}
		<ModalActions onCancel={cancel} onConfirm={save} disabled={!canSave} />
	{/snippet}
</Dialog>

<ConfirmDialog
	bind:open={discardOpen}
	title={t('character-builder.discardTitle')}
	danger
	onConfirm={() => {
		close();
		noteMoment('unsaved');
	}}
>
	<p>{t('character-builder.discardBody')}</p>
</ConfirmDialog>

<style>
	.side {
		display: grid;
		gap: var(--space-3);
	}
</style>
