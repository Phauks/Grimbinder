<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import {
		guessScriptKind,
		loadScript,
		loadScriptText,
		type KindGuess,
		type LoadedScript,
		type ScriptKind,
		type ScriptLoadResult
	} from '#lib/core/data/index.ts';
	import { addAsCharacters, addAsCollection } from '#lib/features/library/add-as-kind.ts';
	import {
		artKey,
		backgroundKey,
		bundleKey,
		clockKey,
		tableKey,
		diceKey,
		converterKey,
		motionKey,
		themeKey,
		gameKey,
		modeKey,
		ruleKey,
		soundKey
	} from '#lib/features/library/library-items.ts';
	import { isAchievementsFile } from '#lib/core/achievements/index.ts';
	import { isInfoTokenSetFile } from '#lib/core/data/info-token-sets.ts';
	import { isArtPackFile, readArtPack } from '#lib/core/art/art-pack.ts';
	import { isBundleFile, readBundleFile } from '#lib/core/workshop/bundle-file.ts';
	import { bundles } from '#lib/features/workshop/bundles.svelte.ts';
	import { isThemeFile, readThemeFile } from '#lib/core/themes/theme-file.ts';
	import { themeProblem } from '#lib/features/themes/theme-text.ts';
	import { libraryThemes } from '#lib/ui/themes/library-themes.svelte.ts';
	import { isDiceSetFile, readDiceSetFile } from '#lib/core/dice-sets/dice-set-file.ts';
	import { isClockFile, readClockFile } from '#lib/core/nomination-clock/clock-file.ts';
	import { isConverterFile, readConverterFile } from '#lib/core/converters/converter-file.ts';
	import { libraryConverters } from '#lib/features/converters/library-converters.svelte.ts';
	import { unpacked } from '#lib/core/open-table/kept-pictures.ts';
	import { readSavedTable } from '#lib/core/open-table/table-file.ts';
	import { isSavedTable } from '#lib/core/open-table/table-kind.ts';
	import { keptPictures } from '#lib/features/open-table/kept-pictures.svelte.ts';
	import { savedTables } from '#lib/features/open-table/saved-tables.svelte.ts';
	import { diceSets } from '#lib/features/dice-sets/dice-sets.svelte.ts';
	import { nominationClocks } from '#lib/features/nomination-clock/nomination-clocks.svelte.ts';
	import { steamItem } from '#lib/core/tabletop-simulator/steam-game.ts';
	import { isTableFile } from '#lib/core/tabletop-simulator/table-file.ts';
	import { isBackgroundFile, readBackgroundFile } from '#lib/core/backgrounds/background-file.ts';
	import { libraryBackgrounds } from '#lib/features/board/library-backgrounds.svelte.ts';
	import { isSoundPackFile, readSoundPack } from '#lib/core/sound/sound-pack.ts';
	import { isDataPackFile } from '#lib/core/word-games/data-pack.ts';
	import { addAchievements, addCards, addDataPack, addLaurel, type Added } from './add-to-store.ts';
	import { soundPacks } from '#lib/features/sound/sound-packs.svelte.ts';
	import { isLaurelFile, isMotionFile, readMotionFile } from '#lib/core/frames/index.ts';
	import { libraryMotions } from '#lib/features/laurels/library-motions.svelte.ts';
	import { characterArt } from '#lib/features/art/art-packs.svelte.ts';
	import { modeFileKind, type FileKind } from '#lib/core/modes/file-kind.ts';
	import { readScriptRules } from '#lib/core/modes/script-files.ts';
	import { addSharedModeFile } from '#lib/features/modes/add-shared.ts';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { chooseScript } from './current-script.svelte.ts';
	import type { FetchedScript } from './fetch-script.ts';
	import { ScriptFetchError } from './script-fetch-error.ts';
	import type { Imported } from './imported.ts';
	import { parseRelaxed, relaxJson } from '#lib/core/data/relaxed-json.ts';
	import type { ScriptSource } from './saved-scripts.ts';
	import TakePhotoButton from './TakePhotoButton.svelte';
	import { isPdf } from './pdf-reader.ts';
	import { describeFile, failureText, importLog } from './import-log.svelte.ts';
	import { sharedRefFromHash } from './share.ts';

	/**
	 * Import (Trevor, 2026-12-22, one box for everything): one box takes a link or pasted JSON,
	 * with Upload File and the photo buttons under it, and a file or link can be dropped anywhere
	 * on the page. What it holds is read from the file: a script goes through the Script check,
	 * then is saved to the user's scripts (the Library) or handed to `onloaded`; a game, game
	 * mode, special rule or other Library item goes to its own store and to `onadded`. Every
	 * problem in a game, mode or rule file is listed, so it can be fixed in the box in one go.
	 */
	interface Props {
		/** Called once a script is saved. */
		onsaved?: (script: LoadedScript) => void;
		/** Called with anything added that is not a script. */
		onadded?: (added: Imported) => void;
		/**
		 * Given, the checked script is handed over here instead of being saved: the page uses
		 * it itself (the Script builder starts from it, Trevor 2026-10-18).
		 */
		onloaded?: (script: LoadedScript, source: ScriptSource) => void;
		busy?: boolean;
		/**
		 * False where only share links are loaded (Search, since the Library has Import):
		 * no button and no drop target, since adding scripts belongs to the Library.
		 */
		button?: boolean;
		/**
		 * How the button is drawn: words, an icon on a page's title row (the Library), or not
		 * at all where a page's ⋯ menu calls `open` (Script builder). Drops still add either way.
		 */
		face?: 'words' | 'icon' | 'none';
		/**
		 * Opened from Modes and rules: how to write a file and the Game designer are in the
		 * heading, in place of the photo buttons, which only read scripts.
		 */
		guide?: boolean;
		/** Links to the File guide, on a page with nothing half done to lose (the Library, Search). */
		fileGuide?: boolean;
	}

	let {
		onsaved,
		onadded,
		onloaded,
		busy = $bindable(false),
		button = true,
		face = 'words',
		guide = false,
		fileGuide = false
	}: Props = $props();

	let addOpen = $state(false);
	let checkOpen = $state(false);
	let guideOpen = $state(false);
	let text = $state('');
	/** Why the last try failed, every problem on its own line. */
	let errors = $state.raw<readonly string[]>([]);
	let errorLink = $state<string | undefined>(undefined);
	let checking = $state.raw<{ result: ScriptLoadResult; source: ScriptSource } | undefined>();
	let fileInput: HTMLInputElement | undefined = $state();
	let photo: TakePhotoButton | undefined = $state();

	const canReadClipboard =
		typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function';

	function clearError() {
		errors = [];
		errorLink = undefined;
	}

	/** Shows why nothing was added: in the box when it is open, else in a toast. */
	function fail(problems: readonly string[]) {
		errors = problems;
		if (!addOpen) toast(t('scripts.add.failed'), problems[0] ?? '');
	}

	async function save(script: LoadedScript, source: ScriptSource) {
		if (onloaded) {
			onloaded(script, source);
			return;
		}
		await chooseScript(script, source);
		onsaved?.(script);
	}

	/**
	 * What the JSON holds, guessed (backlog L23). A guess other than a script is shown with its
	 * reason before anything is added, with a drop-down to change it; a script goes on as before.
	 */
	let kindOpen = $state(false);
	let kindOf = $state.raw<{ guess: KindGuess; fetched: FetchedScript; json: unknown }>();
	let kind = $state<ScriptKind>('script');
	const kindOptions = $derived(
		(['script', 'character', 'collection'] as const).map((k) => ({
			value: k,
			label: t(`library.kindName.${k}`)
		}))
	);

	/** Sources that only publish scripts: their own label wins over the guess. */
	function scriptOnly(source: ScriptSource): boolean {
		return (
			source.kind !== 'paste' && source.kind !== 'file' && !(source.kind === 'link' && !source.page)
		);
	}

	async function settle(fetched: FetchedScript) {
		if (!onloaded) {
			const json = parseRelaxed(fetched.text);
			const modeKind = modeFileKind(json);
			if (modeKind) return addMode(json, modeKind, fetched);
			if (isArtPackFile(json)) return addArt(json);
			if (isAchievementsFile(json)) return shelved(addAchievements(json));
			if (isLaurelFile(json)) return shelved(addLaurel(json));
			if (isMotionFile(json)) return addMotion(json);
			if (isBundleFile(json)) return addBundle(json);
			if (isInfoTokenSetFile(json)) return shelved(addCards(json));
			if (isThemeFile(json)) return addTheme(json);
			if (isClockFile(json)) return addClock(json);
			if (isDiceSetFile(json)) return addDice(json);
			if (isConverterFile(json)) return addConverter(json);
			if (isSoundPackFile(json)) return addSounds(json, fetched.text.length);
			if (isDataPackFile(json)) return shelved(addDataPack(json));
			if (isBackgroundFile(json)) return addBackground(json);
			if (isSavedTable(json)) return addTable(json);
			if (isTableFile(json)) return sortTable(json);
			const guess = guessScriptKind(json, scriptOnly(fetched.source));
			if (guess.kind !== 'script') {
				addOpen = false;
				kindOf = { guess, fetched, json };
				kind = guess.kind;
				kindOpen = true;
				return;
			}
		}
		await settleScript(fetched);
	}

	/**
	 * A game, game mode or special rule file goes into its own store (Trevor, 2026-11-01). One
	 * with problems stays in the box with all of them listed, however it arrived.
	 */
	async function addMode(json: unknown, kind: FileKind, fetched: FetchedScript) {
		const result = addSharedModeFile(json, kind, await loadOfficialData());
		if (!result.ok) {
			text = fetched.text;
			addOpen = true;
			errors = result.issues;
			return;
		}
		addOpen = false;
		if ('game' in result) {
			const { id } = result.game;
			onadded?.({ kind: 'game', id, key: gameKey(id) });
		} else if ('rule' in result) {
			const { id } = result.rule;
			onadded?.({ kind: 'rule', id, key: ruleKey(id) });
		} else {
			const { id } = result.mode;
			onadded?.({ kind: 'mode', id, key: modeKey(id) });
		}
	}

	/** A character art pack goes into this device's packs and opens in the Library (2026-12-17). */
	async function addArt(json: unknown) {
		const read = readArtPack(json);
		if (!read.ok) {
			fail([t(`art.problem.${read.problem}`, { where: read.where ?? '' })]);
			return;
		}
		await characterArt.add(read.pack);
		addOpen = false;
		onadded?.({ kind: 'item', key: artKey(read.pack.id) });
	}

	/** A file that went into its own store opens in the Library. */
	function shelved(added: Added) {
		if ('problem' in added) return fail([added.problem]);
		addOpen = false;
		onadded?.({ kind: 'item', key: added.key });
	}

	/** A laurel motion goes into this device's motions and opens in the Library (2026-12-24). */
	function addMotion(json: unknown) {
		const read = readMotionFile(json);
		if (!read.ok) {
			fail([t(`motions.problem.${read.problem}`)]);
			return;
		}
		libraryMotions.add(read.motion);
		addOpen = false;
		onadded?.({ kind: 'item', key: motionKey(read.motion.id) });
	}

	/** A theme goes into this device's themes and opens in the Library (2026-12-22). */
	function addTheme(json: unknown) {
		const read = readThemeFile(json);
		if (!read.ok) {
			fail(themeProblem(read));
			return;
		}
		libraryThemes.add(read.theme);
		addOpen = false;
		onadded?.({ kind: 'item', key: themeKey(read.theme.id) });
	}

	/** A nomination clock goes into this device's clocks and opens in the Library (2026-12-22). */
	async function addClock(json: unknown) {
		const read = readClockFile(json);
		if (!read.ok) {
			fail([t(`nomination-clock.problem.${read.problem}`, { where: read.where ?? '' })]);
			return;
		}
		await nominationClocks.add(read.clock);
		addOpen = false;
		onadded?.({ kind: 'item', key: clockKey(read.clock.id) });
	}

	/** A table goes into this device's tables and opens in the Library (plan M254). */
	async function addTable(json: unknown) {
		const { table, pictures } = await unpacked(json);
		const read = readSavedTable(table);
		if (!read.ok) return fail([t(`open-table.problem.${read.problem}`)]);
		await keptPictures.addPacked(pictures);
		await savedTables.add(read.table);
		addOpen = false;
		onadded?.({ kind: 'item', key: tableKey(read.table.id) });
	}

	/** A dice set goes into this device's sets and opens in the Library (plan M249). */
	async function addDice(json: unknown) {
		const read = readDiceSetFile(json);
		if (!read.ok) {
			fail([t(`dice-sets.problem.${read.problem}`, { where: read.where ?? '' })]);
			return;
		}
		await diceSets.add(read.set);
		addOpen = false;
		onadded?.({ kind: 'item', key: diceKey(read.set.id) });
	}

	/** A converter goes into this device's converters and opens in the Library (2026-12-24). */
	function addConverter(json: unknown) {
		const read = readConverterFile(json);
		if (!read.ok) {
			fail([t(`converters.problem.${read.problem}`, { where: read.where ?? '' })]);
			return;
		}
		libraryConverters.add(read.converter);
		addOpen = false;
		onadded?.({ kind: 'item', key: converterKey(read.converter.id) });
	}

	/** A sound pack goes into this device's packs and opens in the Library, as Settings' Add does. */
	async function addSounds(json: unknown, size: number) {
		const read = readSoundPack(json, size);
		if (!read.ok) {
			fail([t(`settings.soundPack.problem.${read.problem}`, { where: read.where ?? '' })]);
			return;
		}
		await soundPacks.add(read.pack);
		addOpen = false;
		onadded?.({ kind: 'item', key: soundKey(read.pack.id) });
	}

	/** A board background goes into this device's backgrounds and opens in the Library. */
	async function addBackground(json: unknown) {
		const read = readBackgroundFile(json);
		if (!read.ok) {
			fail([`${read.where}: ${read.problem}`]);
			return;
		}
		await libraryBackgrounds.add(read.file);
		addOpen = false;
		onadded?.({ kind: 'item', key: backgroundKey(read.file.id) });
	}

	/**
	 * A Tabletop Simulator table is no game yet: its cards are sorted into one on a page of their
	 * own (Trevor, 2026-12-26).
	 */
	async function sortTable(json: unknown) {
		const { tableImport } = await import('#lib/features/tabletop-simulator/table-import.svelte.ts');
		if (!tableImport.offer(json)) return fail([t('table-import.nothing')]);
		addOpen = false;
		await goto(resolve('/import-table'));
	}

	/** A collection of Workshop items goes into this device's own and opens in the Library. */
	function addBundle(json: unknown) {
		const read = readBundleFile(json);
		if (!read.ok) {
			fail([t('scripts.add.badCollection')]);
			return;
		}
		bundles.add(read.file);
		addOpen = false;
		onadded?.({ kind: 'item', key: bundleKey(read.file.id) });
	}

	/** Adds what the kind confirmation settled on. */
	async function confirmKind() {
		const chosen = kindOf;
		if (!chosen) return;
		if (kind === 'script') return settleScript(chosen.fetched);
		const json = Array.isArray(chosen.json) ? chosen.json : [chosen.json];
		const script = loadScript(json, await loadOfficialData()).script;
		if (!script) return;
		const { source } = chosen.fetched;
		const name =
			script.meta.name ||
			(source.kind === 'file' ? source.fileName.replace(/\.json$/i, '') : '') ||
			t('library.kindName.collection');
		const key = kind === 'character' ? addAsCharacters(script)[0] : addAsCollection(script, name);
		if (key) onadded?.({ kind: 'item', key });
	}

	/** Parses fetched text, then saves it or asks the Storyteller to check it first. */
	async function settleScript(fetched: FetchedScript) {
		// Hand-edited JSON (comments, trailing commas) loads too.
		const loaded = loadScriptText(relaxJson(fetched.text), await loadOfficialData());
		const result = {
			...loaded,
			problems: [...loaded.problems, ...readScriptRules(loaded.script?.meta).problems]
		};
		logLoaded(result);
		addOpen = false;
		const needsCheck = !result.script || result.problems.some((p) => p.severity !== 'info');
		if (needsCheck) {
			checking = { result, source: fetched.source };
			checkOpen = true;
		} else if (result.script) {
			await save(result.script, fetched.source);
		}
	}

	/** What a script's text loaded as, for the import log. */
	function logLoaded(result: ReturnType<typeof loadScriptText>) {
		const script = result.script;
		importLog.add(
			script
				? `Loaded "${script.name}": ${script.characters.length} characters, ${script.homebrew.length} custom`
				: 'Nothing could be loaded',
			script ? 'found' : 'failed'
		);
		for (const p of result.problems) {
			importLog.add(`${p.where}: ${p.message}`, p.severity === 'error' ? 'failed' : 'step');
		}
	}

	/** `typed`: text to keep in the box, opened, when it fails. */
	async function run(task: () => Promise<FetchedScript>, typed?: string) {
		clearError();
		busy = true;
		try {
			await settle(await task());
		} catch (e) {
			// A refused link or a missing script is expected; anything else is a bug worth logging.
			if (!(e instanceof ScriptFetchError)) reportError(e, { area: 'scripts', notify: false });
			importLog.add(`Failed: ${failureText(e)}`, 'failed');
			errorLink = e instanceof ScriptFetchError ? e.openUrl : undefined;
			// Outside a dialog the reason shows in a toast, so nothing on the page moves.
			if (typed !== undefined) {
				text = typed;
				addOpen = true;
			}
			fail([errorMessage(e)]);
		} finally {
			busy = false;
		}
	}

	/** Loaded when a link or file is first given, so New game opens without it. */
	const fetching = () => import('./fetch-script.ts');

	/** A link, or an address typed without its https:// when it is a script on a site we read. */
	async function fromText(typed: string): Promise<FetchedScript> {
		const text = typed.trim();
		const link = /^https?:\/\//i.test(text);
		if (link || /^[\w.-]+\.[a-z]{2,}\/\S*$/i.test(text)) {
			const { fetchLinkTarget, linkTarget } = await fetching();
			const target = await linkTarget(text);
			if (link || target.kind === 'connector') return fetchLinkTarget(target, text);
		}
		return { text: typed, source: { kind: 'paste' } };
	}

	/** Adds what was typed, pasted or dropped; a game on Steam is looked up on its own page. */
	async function add(typed: string, held?: string): Promise<void> {
		if (onloaded || !steamItem(typed)) return run(() => fromText(typed), held);
		const { tableImport } = await import('#lib/features/tabletop-simulator/table-import.svelte.ts');
		tableImport.ask(typed);
		addOpen = false;
		await goto(resolve('/import-table'));
	}

	async function pasteFromClipboard() {
		clearError();
		try {
			text = await navigator.clipboard.readText();
		} catch {
			errors = [t('scripts.paste.clipboardFailed')];
		}
	}

	function onFile(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		// A PDF or a picture of a script sheet is read like a photo of it (Trevor, 2026-11-05).
		if (file && (isPdf(file) || file.type.startsWith('image/'))) photo?.read(file);
		else if (file) {
			importLog.start(`File received: ${describeFile(file)}`);
			void run(async () => (await fetching()).readScriptFile(file));
		}
	}

	/** Opens the box, holding `held` when given (the file a share link carried). */
	export function open(held = ''): void {
		clearError();
		text = held;
		addOpen = true;
	}

	/**
	 * Imports a link or JSON given on the page itself (New game's Custom), without opening the
	 * box; when it can't be added, the box opens holding it with the reason.
	 */
	export async function importText(typed: string): Promise<void> {
		await add(typed, typed);
	}

	/** Chooses a file, or takes a photo, from buttons the page draws itself. */
	export function upload(): void {
		fileInput?.click();
	}
	export function takePhoto(): void {
		photo?.take();
	}

	/** Loads script text that arrived another way (a share link), through the same checks. */
	export function loadFetched(fetched: FetchedScript): Promise<void> {
		return run(() => Promise.resolve(fetched));
	}

	/** A sheet's QR code: that exact script, added like its link. */
	const addScanned = (hash: string) =>
		void run(async () => {
			const { fetchSharedRef } = await import('./share-codes.ts');
			return fetchSharedRef(sharedRefFromHash(hash)!);
		});

	/** Counts enter/leave pairs, since dragging over child elements fires both repeatedly. */
	let dragDepth = $state(0);
	const dragging = $derived(dragDepth > 0);

	function carriesScript(event: DragEvent): boolean {
		const types = event.dataTransfer?.types ?? [];
		return (
			types.includes('Files') || types.includes('text/plain') || types.includes('text/uri-list')
		);
	}

	function onDragEnter(event: DragEvent) {
		if (!button || !carriesScript(event)) return;
		event.preventDefault();
		dragDepth++;
	}

	function onDragOver(event: DragEvent) {
		if (!carriesScript(event)) return;
		// Without the button nothing is added, but a dropped file still never replaces the app.
		event.preventDefault();
		if (event.dataTransfer) event.dataTransfer.dropEffect = button ? 'copy' : 'none';
	}

	/** Dropping a script file (or a link, or JSON text) loads it like Upload File or Paste. */
	function onDrop(event: DragEvent) {
		dragDepth = 0;
		const data = event.dataTransfer;
		if (!data) return;
		event.preventDefault();
		if (!button) return;
		addOpen = false;
		const file = data.files[0];
		if (file && (isPdf(file) || file.type.startsWith('image/'))) {
			photo?.read(file);
			return;
		}
		if (file) {
			void run(async () => (await fetching()).readScriptFile(file));
			return;
		}
		const dropped = data.getData('text/uri-list').split('\n')[0] || data.getData('text/plain');
		if (dropped.trim()) void add(dropped);
	}
</script>

<!-- Anywhere on the page, so a missed drop never opens the file in place of the app. -->
<svelte:window
	ondragenter={onDragEnter}
	ondragover={onDragOver}
	ondragleave={() => (dragDepth = Math.max(0, dragDepth - 1))}
	ondrop={onDrop}
/>

{#if button && face === 'words'}
	<Button icon="add" aria-haspopup="dialog" disabled={busy} onclick={() => open()}
		>{t('scripts.import.title')}</Button
	>
{:else if button && face === 'icon'}
	<IconButton
		icon="add"
		label={t('scripts.import.title')}
		aria-haspopup="dialog"
		disabled={busy}
		onclick={() => open()}
	/>
{/if}

<!-- Not limited to application/json: some iPad and Android file providers don't label
     .json files with that type, which greyed them out in Pocket Grimoire (PG 126, PG 162). -->
<input
	bind:this={fileInput}
	class="file"
	type="file"
	accept=".json,application/json,text/plain,.pdf,application/pdf,image/*"
	aria-label={t('scripts.picker.fileLabel')}
	onchange={onFile}
/>

<Dialog bind:open={addOpen} title={t('scripts.import.title')}>
	{#snippet headActions()}
		{#if guide}
			<IconButton icon="about" label={t('modes.guide.open')} onclick={() => (guideOpen = true)} />
			<!-- Or build one without writing JSON (Trevor, 2026-10-31). -->
			<IconButton
				icon="buildMode"
				label={t('modes.builder.create')}
				onclick={() => {
					addOpen = false;
					void goto(resolve('/game-designer'));
				}}
			/>
		{:else if fileGuide}
			<IconButton
				icon="fileGuide"
				label={t('workshop.guide.title')}
				href={resolve('/workshop/file-guide')}
			/>
		{/if}
	{/snippet}
	<div class="field">
		<TextField
			label={t('scripts.import.label')}
			bind:value={text}
			multiline
			rows={6}
			spellcheck={false}
			autocomplete="off"
			testid="import-text"
			oninput={clearError}
		/>
		<div class="row">
			<Button icon="pasteJson" onclick={pasteFromClipboard} disabled={!canReadClipboard}
				>{t('scripts.paste.fromClipboard')}</Button
			>
			<!-- Always there, enabled once a site refuses to share its file. -->
			<Button
				icon="openInNewTab"
				disabled={!errorLink}
				onclick={() => errorLink && window.open(errorLink, '_blank', 'noopener,noreferrer')}
				>{t('scripts.link.open')}</Button
			>
			<!-- Choosing a file adds it straight away; a photo opens what it read. Upload File, Take
			     a Photo and Choose a Photo apart (Trevor, 2026-11-06, picked A). -->
			<Button icon="uploadFile" disabled={busy} onclick={upload}>{t('scripts.picker.file')}</Button>
			{#if !guide}
				<Button icon="photo" disabled={busy} onclick={takePhoto}>{t('scripts.picker.photo')}</Button
				>
				<Button icon="choosePhoto" disabled={busy} onclick={() => photo?.choose()}
					>{t('scripts.picker.choosePhoto')}</Button
				>
			{/if}
		</div>
	</div>
	<div class="errors" {@attach moreGlow} role="status">
		{#if errors.length === 1}
			{errors[0]}
		{:else if errors.length > 1}
			<ul>
				{#each errors as problem (problem)}<li>{problem}</li>{/each}
			</ul>
		{/if}
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (addOpen = false)}
			onConfirm={() => void add(text)}
			disabled={busy || text.trim() === ''}
		/>
	{/snippet}
</Dialog>

{#if guide}<LazyDialog
		load={() => import('#lib/features/modes/ModeFormatGuide.svelte')}
		bind:open={guideOpen}
	/>{/if}

<!-- The guessed kind, with why (Trevor, 2026-10-22: "show guess with a dropdown, show reason
     for choice"). -->
<Dialog bind:open={kindOpen} title={t('scripts.kind.title')}>
	<div class="field">
		<Select
			label={t('scripts.kind.label')}
			value={kind}
			options={kindOptions}
			onChange={(v) => (kind = v)}
		/>
		<p class="reason" data-testid="kind-reason">
			{kindOf ? t(`scripts.kind.reason.${kindOf.guess.reason}`) : ''}
		</p>
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (kindOpen = false)}
			onConfirm={() => {
				kindOpen = false;
				void confirmKind();
			}}
		/>
	{/snippet}
</Dialog>

<!-- A photo of a printed script: read on the device, then reviewed (plan M54). -->
<TakePhotoButton
	bind:this={photo}
	button={false}
	onopen={() => (addOpen = false)}
	onconfirm={(script, source) => void save(script, source)}
	onlink={addScanned}
/>

<LazyDialog
	load={() => import('./ScriptCheckDialog.svelte')}
	bind:open={checkOpen}
	result={checking?.result}
	source={checking?.source}
	onconfirm={(script, source) => void save(script, source)}
/>

<!-- An overlay, so the page never moves while something is dragged over it. -->
<div class="drop" class:active={dragging} aria-hidden={!dragging} data-testid="drop-overlay">
	<p>{t('scripts.dropHint')}</p>
</div>

<style>
	.drop {
		position: fixed;
		inset: 0;
		z-index: var(--z-raised);
		display: grid;
		place-items: center;
		padding: var(--space-5);
		border: 3px dashed var(--accent);
		background: var(--backdrop);
		pointer-events: none;
		opacity: 0;
		transition: opacity var(--duration-fast) var(--ease-out);
	}
	.drop.active {
		opacity: 1;
	}
	.drop p {
		margin: 0;
		padding: var(--space-4);
		border-radius: var(--card-radius);
		background: var(--card-background);
		color: var(--heading);
		font-size: 1.3rem;
	}
	.file {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
		pointer-events: none;
	}
	.field {
		margin: var(--space-3) 0 0;
	}
	.reason {
		min-height: 1lh;
		margin: var(--space-1) 0 0;
		color: var(--on-sheet-muted);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-top: var(--space-1);
	}
	/* Room for the problems is always reserved, so they never move the buttons. */
	.errors {
		height: 5lh;
		margin-top: var(--space-2);
		overflow-y: auto;
		color: var(--evil-text);
		overflow-wrap: anywhere;
	}
	.errors ul {
		margin: 0;
		padding-inline-start: var(--space-4);
	}
</style>
