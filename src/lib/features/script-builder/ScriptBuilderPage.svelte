<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { foldForSearch } from '#lib/core/text/fold.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import { onMount } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import {
		loadScript,
		scriptToJson,
		sortByStandardOrder,
		type Character,
		type CharacterId,
		type CharacterType,
		type GameData,
		type LoadedScript
	} from '#lib/core/data/index.ts';
	import {
		builtScriptJson,
		expectedScriptCounts,
		usualScriptCounts
	} from '#lib/core/rules/setup/script-builder.ts';
	import { scriptModes } from '#lib/core/modes/registry.ts';
	import { TEENSYVILLE } from '#lib/core/modes/library/teensyville.ts';
	import { scriptFacts } from '#lib/core/rules/setup/script-facts.ts';
	import CharacterDialog from '#lib/features/characters/CharacterDialog.svelte';
	import CharacterPicker from '#lib/features/characters/CharacterPicker.svelte';
	import CharacterSearchBox from '#lib/features/characters/CharacterSearchBox.svelte';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import {
		chooseScript,
		currentScript,
		recentScripts,
		restoreScripts
	} from '#lib/features/scripts/current-script.svelte.ts';
	import {
		reloadSavedScript,
		sameScript,
		type SavedScript,
		type ScriptSource,
		type VariationOf
	} from '#lib/features/scripts/saved-scripts.ts';
	import { shareTargetFor } from '#lib/features/scripts/share-codes.ts';
	import ShareControl from '#lib/features/scripts/ShareControl.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ImportBox from '#lib/features/scripts/ImportBox.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import { timestampName } from '#lib/core/timestamp-name.ts';
	import BuilderTools from '#lib/ui/builder/BuilderTools.svelte';
	import OpenSavedDialog from '#lib/ui/builder/OpenSavedDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import LibraryBrowser from '#lib/features/library/LibraryBrowser.svelte';
	import PreviewToggle from '#lib/features/library/PreviewToggle.svelte';
	import type { ScriptRow } from '#lib/features/library/ScriptPane.svelte';
	import { fileNameFor } from '#lib/ui/download.ts';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import {
		gameHasType,
		gameRuleset,
		gameTypeOrder,
		typePlural,
		useGameWords
	} from '#lib/features/reference/game-words.svelte.ts';
	import { gameDealtTypes } from '#lib/core/rules/setup/distribution.ts';
	import {
		builderRuleset,
		DEFAULT_GAME,
		gameCharacterEntries,
		gameCharacters
	} from '#lib/core/data/game-characters.ts';
	import CharacterBuilderDialog from '#lib/features/character-builder/CharacterBuilderDialog.svelte';
	import type { SavedCharacter } from '#lib/features/character-builder/saved-characters.ts';
	import { savedCharacters } from '#lib/features/character-builder/stores.svelte.ts';
	import { scriptBuilderDraft as draft } from './draft.svelte.ts';
	import ScriptCheck from './ScriptCheck.svelte';
	import ScriptDetails from './ScriptDetails.svelte';
	import { chosenHomebrew, draftRules, isEmptyDraft, isTeensyville, metaRules } from './draft.ts';
	import { replaceBuilt } from './replace-saved.svelte.ts';
	import type { HomebrewCollection } from './homebrew-wiki-api.ts';
	import {
		homebrewCollection,
		homebrewCollections,
		homebrewFromScript,
		type HomebrewSet
	} from './homebrew-wiki.ts';

	/**
	 * Build a script (Trevor, 2026-10-16): name and author, characters by type with their
	 * ability text, and the script check as it grows. Characters come from TPI or from a BotC
	 * Homebrew Wiki collection (2026-10-17), credited to their creators. Save puts it in the
	 * same saved scripts the Scripts page and New game use.
	 */

	/** Clocktower's seated types, whose usual counts the builder checks. */
	const SEATED = ['townsfolk', 'outsider', 'minion', 'demon'] as const;
	/** The game's dealt types, then its others, in the game's order (Werewolf's own types). */
	const dealtNow = $derived(gameDealtTypes(gameRuleset()));
	const othersNow = $derived(
		gameTypeOrder().filter((type) => gameHasType(type) && !dealtNow.includes(type))
	);
	const isSeated = (type: CharacterType): type is (typeof SEATED)[number] =>
		(SEATED as readonly CharacterType[]).includes(type);

	let data = $state.raw<GameData>();
	let query = $state('');
	/**
	 * Lists only the characters on the script, still searched (Trevor, 2026-10-18), as in setup:
	 * every chosen one, whichever source it came from (it was the "On script" source until
	 * Trevor split it out the same day, as a state rather than a place characters come from).
	 */
	let selectedOnly = $state(false);
	let saving = $state(false);
	let clearOpen = $state(false);
	let openOpen = $state(false);
	let libraryBrowser = $state<LibraryBrowser>();
	/** A script waiting to replace the builder's changes once confirmed. */
	let replacing = $state.raw<{ name: string; fill: () => void }>();
	let replaceOpen = $state(false);

	/** Where the list's characters come from. */
	type Source = 'official' | 'homebrew' | 'mine';
	let source = $state<Source>('official');
	/**
	 * Official's sub-choice, in the collection's place (Trevor, 2026-10-18): the base three
	 * editions, Carousel, or both. The Fabled and Loric are listed with either.
	 */
	type OfficialPart = 'all' | 'base' | 'carousel';
	let officialPart = $state<OfficialPart>('all');
	const BASE_THREE = ['tb', 'bmr', 'snv'];
	const RULE_EDITIONS = ['fabled', 'loric'];
	function inPart(character: Character): boolean {
		const edition = character.edition ?? '';
		if (officialPart === 'all' || RULE_EDITIONS.includes(edition)) return true;
		return BASE_THREE.includes(edition) === (officialPart === 'base');
	}
	let collections = $state.raw<HomebrewCollection[]>([]);
	let collectionId = $state('');
	let collectionOpen = $state(false);
	const currentCollection = $derived(collections.find((c) => c.id === collectionId));
	let homebrewSet = $state.raw<HomebrewSet>();
	let homebrewError = $state('');

	async function showHomebrew() {
		source = 'homebrew';
		if (collections.length) return;
		try {
			collections = await homebrewCollections();
			homebrewError = '';
			if (!collectionId && collections[0]) await pickCollection(collections[0].id);
		} catch (e) {
			homebrewError = errorMessage(e);
		}
	}

	async function pickCollection(id: string) {
		collectionId = id;
		homebrewSet = undefined;
		try {
			// Homebrew can be chosen before the official characters have loaded; wait for them
			// rather than leave the collection empty.
			const set = await homebrewCollection(id, data ?? (await loadOfficialData()));
			if (collectionId === id) homebrewSet = set;
			homebrewError = '';
		} catch (e) {
			if (collectionId === id) homebrewError = errorMessage(e);
		}
	}

	/**
	 * `/build-script#edit=<scriptId>` opens that saved script here (the hash never reaches the
	 * server), e.g. from the Library. Cleared once read.
	 */
	function openFromHash() {
		const id = new URLSearchParams(location.hash.slice(1)).get('edit');
		if (!id) return;
		history.replaceState(history.state, '', location.pathname);
		// Already on the builder (perhaps with changes not saved yet): carry on with it.
		if (id === draft.current.editing) return;
		const saved = recentScripts.list.find((s) => s.scriptId === id);
		if (saved) chooseSaved(saved);
	}

	onMount(() => {
		void Promise.all([loadOfficialData(), restoreScripts()])
			.then(([d]) => {
				data = d;
				openFromHash();
			})
			.catch((e) => reportError(e, { area: 'script-builder' }));
	});

	const d = $derived(draft.current);
	let adder = $state<ImportBox>();
	/**
	 * The game the script is built for (Trevor, 2026-12-18: "choose the game it is built for"):
	 * its characters, types and words are the builder's, and its game modes and usual script
	 * counts (Trevor, 2026-12-18: the details follow the chosen game). Only Blood on the
	 * Clocktower has editions and Homebrew Wiki characters.
	 */
	const game = $derived(d.game ?? DEFAULT_GAME);
	const ruleset = $derived(builderRuleset(game));
	const isBotc = $derived(game === DEFAULT_GAME);
	useGameWords(() => ruleset);
	/** The game's own characters: TPI's in their Sort Order, or another game's as it lists them. */
	const official = $derived(
		data ? (isBotc ? sortByStandardOrder(data.characters) : gameCharacters(game, data)) : []
	);
	/** Another game's script: Homebrew Wiki characters and editions are Blood on the Clocktower's. */
	function gameChosen(next: string) {
		if (next !== DEFAULT_GAME) {
			source = source === 'homebrew' ? 'official' : source;
			officialPart = 'all';
		}
	}
	const json = $derived(
		data
			? builtScriptJson(
					d.ids,
					{
						name: d.name,
						author: d.author,
						version: d.scriptVersion,
						description: d.description,
						fonts: d.fonts,
						game,
						rules: metaRules(d)
					},
					data,
					chosenHomebrew(d)
				)
			: undefined
	);
	/** The script as it would be saved; undefined until a character is chosen. */
	const built = $derived.by((): LoadedScript | undefined => {
		if (!data || !json || d.ids.length === 0) return undefined;
		return loadScript(json, data).script;
	});
	const builtJson = $derived(built ? scriptToJson(built) : undefined);
	const facts = $derived(
		data && built ? scriptFacts(built.characters, data.jinxes, built.homebrewJinxes) : undefined
	);
	/** The script's own characters, so homebrew ones show as badges too. */
	const onScript = $derived(new Map(built?.characters.map((c) => [c.id, c])));
	const chosenHomebrewCharacters = $derived(
		built?.characters.filter((c) => built.homebrew.includes(c.id)) ?? []
	);
	/**
	 * The Character builder opens over the Script builder (Trevor, 2026-10-18: "open that page
	 * as a modal so we don't move away"): a new character goes on the script once saved, and an
	 * edited one takes its old place.
	 */
	let builderOpen = $state(false);
	let builderSavedId = $state<string>();
	let builderReplaces = $state<CharacterId>();
	function buildCharacter(savedId?: string, replaces?: CharacterId) {
		builderSavedId = savedId;
		builderReplaces = replaces;
		builderOpen = true;
	}
	function builtCharacter(saved: SavedCharacter) {
		const id = saved.entry.id as CharacterId;
		if (builderReplaces) draft.replaceHomebrew(builderReplaces, id, saved.entry);
		else if (!d.ids.includes(id)) draft.toggle(id, { entry: saved.entry });
	}

	/** Characters made in the Character builder on this device (Trevor, 2026-10-17). */
	const mine = $derived.by(() => {
		const own = savedCharacters.list.filter((c) => (c.game ?? DEFAULT_GAME) === game);
		if (!data || own.length === 0) return { characters: [], entries: {} };
		return homebrewFromScript(
			[{ id: '_meta', name: '', ...(isBotc ? {} : { ruleset: game }) }, ...own.map((c) => c.entry)],
			data
		);
	});
	const characters = $derived(
		selectedOnly
			? sortByStandardOrder(built?.characters ?? [])
			: source === 'homebrew'
				? sortByStandardOrder(homebrewSet?.characters ?? [])
				: source === 'mine'
					? sortByStandardOrder(mine.characters)
					: isBotc
						? official.filter(inPart)
						: official
	);

	function choose(id: CharacterId) {
		const entry =
			source === 'homebrew'
				? homebrewSet?.entries[id]
				: source === 'mine'
					? mine.entries[id]
					: gameCharacterEntries(game).get(id);
		if (entry && !d.ids.includes(id)) {
			draft.toggle(id, { entry, credit: homebrewSet?.credits[id] });
		} else draft.toggle(id);
	}

	function creatorOf(character: Character): string | undefined {
		const creator = selectedOnly
			? d.credits[character.id]?.creator
			: homebrewSet?.credits[character.id]?.creator;
		if (creator) return t('script-builder.by', { creator });
		// On the script, a homebrew character with no known creator still says it is homebrew.
		if (selectedOnly && built?.homebrew.includes(character.id)) {
			return t('script-builder.source.homebrew');
		}
		return undefined;
	}
	const counts = $derived(facts?.counts);
	/** The sticky band's height, so each type's header pins just below it. */
	let bandHeight = $state(0);
	/** The character whose page is open; made on first use, as in setup. */
	let info = $state.raw<Character>();
	let infoOpen = $state(false);
	/** A homebrew character's page where it came from, when known (its Homebrew Wiki page). */
	const infoPage = $derived(
		info ? (homebrewSet?.credits[info.id]?.url ?? d.credits[info.id]?.url) || undefined : undefined
	);
	/**
	 * What the script should have of each type: the game's usual counts, or its chosen game
	 * mode's (Teensyville), or what the builder set (Trevor, 2026-10-26). A guide, never a
	 * limit; none for a game whose scripts have no usual counts.
	 */
	const mode = $derived(d.mode ? scriptModes(ruleset).find((m) => m.id === d.mode) : undefined);
	const expected = $derived(expectedScriptCounts(usualScriptCounts(ruleset, mode), d.expected));
	const savedRecord = $derived(recentScripts.list.find((s) => s.scriptId === d.editing));
	const isSaved = $derived(
		!!savedRecord && !!builtJson && sameScript(savedRecord, { json: builtJson })
	);

	/** Saves over the script being edited, or as a new script when `asNew` (the old one stays). */
	async function save(asNew = false) {
		if (!built || saving) return;
		// Nothing is saved without a name (Trevor, 2026-10-18): a timestamp, kept in the draft.
		if (!d.name.trim()) draft.setName(timestampName());
		saving = true;
		try {
			const editing = asNew ? undefined : savedRecord;
			// A copy of a saved built script is a variation of it as it was saved. Snapshots, as
			// storage takes plain objects and these are reactive state.
			const variationOf: VariationOf | undefined = $state.snapshot(
				asNew && savedRecord
					? { name: savedRecord.name, source: { kind: 'built' }, json: savedRecord.json }
					: d.variationOf
			);
			if (!built) return;
			await chooseScript(built, { kind: 'built', ...(variationOf ? { variationOf } : {}) });
			const saved = currentScript.saved;
			if (!saved || saved.scriptId === 'unsaved') {
				toast(t('script-builder.saveFailed'));
				return;
			}
			// A script made here is replaced by its new version; one opened from elsewhere is kept.
			if (editing && editing.scriptId !== saved.scriptId && editing.source.kind === 'built') {
				await replaceBuilt(editing, saved);
			}
			draft.setEditing(saved.scriptId, variationOf);
		} catch (e) {
			reportError(e, { area: 'script-builder' });
		} finally {
			saving = false;
		}
	}

	const shareTarget = $derived.by(() => {
		const out = builtJson;
		return out
			? () => shareTargetFor({ json: out, source: { kind: 'built' } }, location.origin)
			: undefined;
	});

	/** Fills the builder at once when it is empty; otherwise asks before replacing its changes. */
	function replaceDraft(name: string, fill: () => void) {
		if (isEmptyDraft(d)) fill();
		else {
			replacing = { name, fill };
			replaceOpen = true;
		}
	}

	/** A script tapped in the Library: a saved one opens to edit, a profile one as a base. */
	function pickScript(row: ScriptRow) {
		if (row.listing.saved) return chooseSaved(row.listing.saved);
		openOpen = false;
		replaceDraft(row.listing.row.name, () => {
			const script = data ? reloadSavedScript(row.shareable, data) : undefined;
			if (script) fill(script, row.shareable.source);
		});
	}

	function chooseSaved(saved: SavedScript) {
		openOpen = false;
		replaceDraft(saved.name, () => openSaved(saved));
	}

	/** Puts a saved script on the builder, homebrew characters included. */
	function openSaved(saved: SavedScript) {
		if (!data) return;
		const script = reloadSavedScript(saved, data);
		if (script)
			fill(script, saved.source, saved.source.kind === 'built' ? saved.scriptId : undefined);
	}

	/**
	 * A script added with Import is a base to build from (Trevor, 2026-10-18): it fills
	 * the builder, and is saved only when the builder saves it.
	 */
	function useAsBase(script: LoadedScript, source: ScriptSource) {
		replaceDraft(script.name, () => fill(script, source));
	}

	/** Puts a script on the builder; `editing` is the saved built script that saving replaces. */
	function fill(script: LoadedScript, source: ScriptSource, editing?: string) {
		if (!data) return;
		const kept = draft.current.credits;
		const json = scriptToJson(script);
		const { entries } = homebrewFromScript(json, data);
		// Editing a script made elsewhere makes a variation of it; a built one keeps its own.
		const variationOf: VariationOf | undefined =
			source.kind === 'built'
				? source.variationOf
				: { name: script.name, source: $state.snapshot(source), json };
		const game = script.meta.ruleset;
		draft.replace({
			version: 3,
			...(game ? { game } : {}),
			name: script.name,
			author: script.meta.author ?? '',
			...(script.meta.version ? { scriptVersion: script.meta.version } : {}),
			...(script.meta.description ? { description: script.meta.description } : {}),
			...(script.meta.fonts ? { fonts: script.meta.fonts } : {}),
			...(!game && isTeensyville(script.characters.filter((c) => isSeated(c.type)).length)
				? { mode: TEENSYVILLE.id }
				: {}),
			...draftRules(script.meta),
			ids: script.characters.map((c) => c.id),
			homebrew: entries,
			// Credits aren't part of a script; keep the ones this device already knows.
			credits: Object.fromEntries(Object.entries(kept).filter(([id]) => id in entries)),
			...(editing ? { editing } : {}),
			...(variationOf ? { variationOf } : {})
		});
	}
</script>

<svelte:window onhashchange={openFromHash} />

<Page title={t('script-builder.heading')}>
	{#snippet actions()}
		<!-- Drawn by ⋯; drops still add a script anywhere on the page. -->
		<ImportBox bind:this={adder} face="none" onloaded={useAsBase} />
		<BuilderTools
			save={{
				ready: !!built,
				saved: isSaved,
				editing: !!savedRecord,
				busy: saving,
				onSave: () => save(),
				onSaveNew: () => save(true)
			}}
			openLabel={t('script-builder.open')}
			openDisabled={!data}
			onOpen={() => (openOpen = true)}
			downloadLabel={t('script-builder.download')}
			downloadDisabled={!builtJson}
			json={builtJson}
			fileName={fileNameFor(d.name, 'script')}
			jsonTitle={d.name || t('common.none')}
			clearLabel={t('script-builder.clear')}
			clearDisabled={isEmptyDraft(d)}
			onClear={() => (clearOpen = true)}
			more={[
				{
					value: 'add-script',
					label: t('scripts.import.title'),
					icon: 'add',
					onSelect: () => adder?.open()
				},
				{
					value: 'new-character',
					label: t('character-builder.newCharacter'),
					icon: 'buildCharacter',
					onSelect: () => buildCharacter()
				}
			]}
		>
			<ShareControl
				what="script"
				title={d.name || t('common.none')}
				author={d.author}
				version={d.scriptVersion}
				target={shareTarget}
			/>
		</BuilderTools>
	{/snippet}

	{#snippet side()}
		<ErrorBoundary area="script-builder">
			<ScriptDetails {expected} onGame={gameChosen} characters={built?.characters ?? []} />

			<div class="source">
				<Select
					label={t('script-builder.source')}
					hideLabel
					value={source}
					options={[
						// The game's own characters, named as the game (Trevor, 2026-12-18).
						{ value: 'official', label: ruleset.name },
						// The Homebrew Wiki's characters are Blood on the Clocktower's.
						...(isBotc
							? [{ value: 'homebrew' as const, label: t('script-builder.source.homebrew') }]
							: []),
						{ value: 'mine', label: t('script-builder.source.mine') }
					]}
					onChange={(value) => (value === 'homebrew' ? void showHomebrew() : (source = value))}
				/>
				<!-- Always in place, so switching source never moves the page: Official's editions,
				     or the Homebrew Wiki collection (disabled for My characters). A game with no
				     editions has none (Trevor, 2026-12-18). -->
				{#if source === 'official' && isBotc}
					<Select
						label={t('script-builder.editions')}
						hideLabel
						value={officialPart}
						options={[
							{ value: 'all', label: t('script-builder.editions.all') },
							{ value: 'base', label: t('script-builder.editions.base') },
							{ value: 'carousel', label: t('script-builder.editions.carousel') }
						]}
						onChange={(value) => (officialPart = value)}
					/>
				{:else if source !== 'official'}
					<!-- A search over the collections, not a drop-down of all of them (Trevor, 2026-10-18),
				     so it stays usable when more sources (Bloodstar) are added. -->
					<Button
						disabled={source !== 'homebrew' || collections.length === 0}
						aria-label={t('script-builder.collectionOf', {
							name: currentCollection?.name || t('common.none')
						})}
						onclick={() => (collectionOpen = true)}
						data-testid="builder-collection">{currentCollection?.name || t('common.none')}</Button
					>
				{/if}
			</div>
			<p class="source-error" role="status" data-testid="homebrew-error">
				{source === 'homebrew' ? homebrewError : ''}
			</p>
			<ScriptCheck
				{facts}
				{onScript}
				homebrew={chosenHomebrewCharacters}
				credits={d.credits}
				onEditCharacter={buildCharacter}
			/>
		</ErrorBoundary>
	{/snippet}

	<ErrorBoundary area="script-builder">
		<!-- The counts and search stay in view while the list scrolls. -->
		<div class="list">
			<div class="counts" bind:offsetHeight={bandHeight}>
				<!-- Two groups: if they don't fit on one line, Travellers, Fabled and Loric go on the
				     second together (Trevor, 2026-10-18), never wherever the line happens to break. -->
				<div
					class="types"
					role="list"
					aria-label={t('script-builder.counts')}
					data-testid="builder-counts"
				>
					{#each [dealtNow, othersNow].filter((g) => g.length) as group, i (i)}
						<div class="group" role="presentation">
							{#each group as type (type)}
								{@const n = counts?.[type] ?? 0}
								{@const target = expected[type]}
								<span
									class="type"
									role="listitem"
									data-type={type}
									data-off={target !== undefined && n !== target ? '' : undefined}
								>
									<span class="label">{typePlural(type)}</span>
									<!-- The count and its usual number as one, e.g. "9/13". -->
									<span class="nums"
										><span class="n"><CountBadge count={n} testid="count-{type}" /></span
										>{#if target !== undefined}<span class="of" data-testid="expected-{type}"
												>/{target}</span
											>{/if}</span
									>
								</span>
							{/each}
						</div>
					{/each}
				</div>
				<div class="find">
					<CharacterSearchBox bind:query shortcut />
					<IconButton
						icon="selectedOnly"
						label={t('script-builder.selectedOnly')}
						aria-pressed={selectedOnly}
						onclick={() => (selectedOnly = !selectedOnly)}
					/>
				</div>
			</div>
			<CharacterPicker
				{characters}
				mode="multi"
				selected={d.ids}
				bind:query
				showSearch={false}
				collapsibleKey="script-builder"
				surface="page"
				contained={false}
				types={[...dealtNow, ...othersNow]}
				counts
				marker={source === 'official' && !selectedOnly ? undefined : creatorOf}
				pinTop="calc(var(--app-top) + {Math.max(0, bandHeight - 1)}px)"
				onInfo={(character) => {
					info = character;
					infoOpen = true;
				}}
				onSelect={choose}
			/>
		</div>
	</ErrorBoundary>
</Page>

{#if info}
	<CharacterDialog bind:open={infoOpen} character={info} sourcePage={infoPage} />
{/if}

<OpenSavedDialog
	bind:open={collectionOpen}
	title={t('script-builder.collection')}
	items={collections}
	key={(c) => c.id}
	search={{
		label: t('script-builder.collectionSearch'),
		matches: (c, words) => words.every((w) => foldForSearch(c.name).includes(w))
	}}
	onChoose={(c) => {
		collectionOpen = false;
		void pickCollection(c.id);
	}}
	testid="builder-collections"
>
	{#snippet row(c)}{c.name}{/snippet}
</OpenSavedDialog>

<!-- The Library's file manager, scripts only (Trevor, 2026-10-18), not a bare list. -->
<Dialog bind:open={openOpen} title={t('script-builder.openTitle')} size="max">
	{#snippet headActions()}<PreviewToggle browser={libraryBrowser} />{/snippet}
	<div class="library" {@attach moreGlow} data-testid="builder-saved-list">
		<LibraryBrowser
			bind:this={libraryBrowser}
			kind="script"
			pickLabel={t('script-builder.openPicked')}
			onpick={(pick) => pick.kind === 'script' && pickScript(pick.script)}
		/>
	</div>
</Dialog>

<ConfirmDialog
	bind:open={replaceOpen}
	title={t('script-builder.openReplace', { name: replacing?.name || t('common.none') })}
	danger
	onConfirm={() => replacing?.fill()}
>
	<p>{t('script-builder.openReplaceBody')}</p>
</ConfirmDialog>

<ConfirmDialog
	bind:open={clearOpen}
	title={t('script-builder.clearTitle')}
	danger
	onConfirm={() => draft.clear()}
>
	<p>{t('script-builder.clearBody')}</p>
</ConfirmDialog>

<CharacterBuilderDialog
	bind:open={builderOpen}
	savedId={builderSavedId}
	onsaved={builtCharacter}
	{game}
/>

<style>
	/* A max dialog doesn't scroll itself: its content does. */
	.library {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
	}
	.list {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
	}
	/* The counts and search stay in view, at the top of the screen, while the list scrolls. */
	.counts {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
		position: sticky;
		top: var(--app-top);
		z-index: var(--z-raised);
		/* Edge to edge on a phone, like setup's counts. */
		margin-inline: calc(-1 * var(--page-gutter));
		padding: var(--space-2) var(--page-gutter);
		/* The page's own background, pinned to the window as the body's is, so it lines up. */
		background: var(--page-background, var(--surface));
		background-attachment: fixed;
		box-shadow: 0 1px 0 var(--border);
	}
	/* A computer window: the side column is beside it, so the band stays within its column. */
	@media (min-width: 75rem) {
		.counts {
			/* Under the column's glowing line (ui/more-glow.ts). */
			z-index: var(--z-pinned-top);
			margin-inline: 0;
			padding-inline: 0;
		}
	}
	/* Compact, so the counts and search stay a short bar while the list scrolls under. */
	.types,
	.group {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}
	/* Small enough that the four seated types fit one line on a phone (an iPhone 13, with a
	   little room to spare in Atkinson Hyperlegible Next). */
	.types {
		font-size: 0.7rem;
	}
	/* Search, then Show only selected right beside it, as in setup. */
	.find {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-2);
	}
	.find :global(.icon-button) {
		background: var(--surface-raised);
		box-shadow: var(--button-ring);
	}
	@media (hover: hover) {
		.find :global(.icon-button:hover:not(:disabled)) {
			background: var(--surface-selected);
		}
	}
	.type {
		display: flex;
		align-items: center;
		gap: 0.25em;
		padding: 0 0.45em;
		border-radius: var(--radius-full);
		background: var(--surface-raised);
	}
	.types .label {
		color: var(--on-surface-muted);
	}
	/* The badge as tall as the pill's line, so the counts keep to their rows. */
	.types .n {
		display: inline-flex;
		margin-inline-end: 0.1em;
		font-size: 0.7em;
	}
	.types .nums {
		display: inline-flex;
		align-items: center;
		font-variant-numeric: tabular-nums;
	}
	.types .of {
		color: var(--on-surface-muted);
	}
	/* Not what a script of this size usually has: ringed as setup's counts are, never blocked. */
	.type[data-off] {
		box-shadow: inset 0 0 0 2px var(--accent);
	}
	/* Sources on one row, the collection under them, so three choices fit a phone. */
	.source {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
	}
	.source-error {
		margin: 0;
		min-height: 1.4em;
		color: var(--evil-text);
		font-size: 0.85rem;
	}
</style>
