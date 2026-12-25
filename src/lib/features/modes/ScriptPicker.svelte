<script lang="ts">
	import { untrack } from 'svelte';
	import {
		collectionGame,
		collectionScripts,
		loadScript,
		OFFICIAL_EDITIONS,
		SCRIPT_COLLECTIONS
	} from '#lib/core/data/index.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import ScriptByline from '#lib/features/player/ScriptByline.svelte';
	import ScriptSourceButton from '#lib/features/scripts/ScriptSourceButton.svelte';
	import ImportBox from '#lib/features/scripts/ImportBox.svelte';
	import type { ImportedForGame } from '#lib/features/scripts/imported.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Spinner from '#lib/ui/primitives/Spinner.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { chooseScript, currentScript } from '#lib/features/scripts/current-script.svelte.ts';
	import { describeSource, sourcePage } from '#lib/features/scripts/saved-scripts.ts';
	import {
		siteScript,
		siteTarget,
		siteVersions
	} from '#lib/features/scripts/site-versions.svelte.ts';
	import { compareVersions } from '#lib/core/connectors/connector-versions.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import {
		collectionChoices,
		collectionChoiceValue,
		ownGameFile,
		ownGameScripts,
		searchableScripts,
		type ScriptChoice,
		type ScriptChoiceOption
	} from './script-choices.svelte.ts';
	import { scriptVersions } from './script-versions.ts';
	import {
		linkedChoice,
		linkedCollection,
		linkedCollections,
		linkedCollectionValue,
		linkedOptions,
		OFFERED
	} from './linked-collections.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import type { FetchedScript } from '#lib/features/scripts/fetch-script.ts';
	import { ScriptFetchError } from '#lib/features/scripts/script-fetch-error.ts';
	import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';

	/**
	 * Choosing the script on New game and wherever a script is picked. Under the two drop-downs,
	 * on a line kept in place, the chosen script's versions are a drop-down (N/A when it has
	 * none) beside its author and its source page (Trevor, 2026-10-19).
	 */
	interface Props {
		label: string;
		value: ScriptChoice;
		onChange: (value: ScriptChoice) => void;
		/**
		 * Only the collections whose scripts play this game (New game's Game drop-down, Trevor
		 * 2026-12-17); a script of one's own plays any game. Left out, every collection.
		 */
		game?: string;
		/**
		 * The scripts as a list under the Collection drop-down, in place of a second drop-down
		 * (New game, Trevor 2026-12-17: "script becomes a list, because it gets previewed next
		 * to it"), with Collections or Custom above it (Trevor, 2026-12-22, option B): Custom
		 * has the import box in place of the Collection drop-down, over this device's scripts.
		 */
		list?: boolean;
		/** Something other than a script was imported here: the screen uses it. */
		onimported?: (added: ImportedForGame) => void;
	}

	let { label, value, onChange, game, list = false, onimported }: Props = $props();

	const editions = OFFICIAL_EDITIONS.map((e) => ({ value: e.id as ScriptChoice, label: e.name }));
	const isEdition = (v: ScriptChoice) => editions.some((e) => e.value === v);

	/**
	 * A collection, then a script in it (Trevor, 2026-12-16, option B of "Script collections"):
	 * two drop-downs side by side, in place of Official or Custom. Starter holds the three
	 * editions, Saved this device's and the account's scripts; the Collection list ends with
	 * Find more scripts, which opens the Choose a script sheet. In a list, Saved is the Custom
	 * side instead.
	 */
	const SAVED = 'saved';
	const OWN_SCRIPTS = 'own';
	const ownGame = $derived(ownGameFile(game ?? ''));
	const ownScripts = $derived(ownGame ? ownGameScripts(ownGame) : []);
	const others = $derived(searchableScripts());
	const bundled = collectionChoices();
	/** The collections whose scripts play the game; every one for a game with none. */
	const collections = $derived.by(() => {
		const played = SCRIPT_COLLECTIONS.filter((c) => collectionGame(c) === game);
		return played.length > 0 ? played : SCRIPT_COLLECTIONS;
	});
	/**
	 * Collections from the Workshop that link to scripts, which people make for the main game's
	 * script sites; like its own collections, a game without any lists them too.
	 */
	const linked = $derived(
		collections.some((c) => collectionGame(c) === MAIN_GAME.id) ? linkedCollections() : []
	);
	const collectionOptions = $derived([
		// A game of one's own that comes with scripts lists those, under its name.
		...(ownScripts.length
			? [{ value: OWN_SCRIPTS, label: ownGame?.name ?? '' }]
			: collections.map((c) => ({ value: c.id as string, label: t(`modes.collection.${c.id}`) }))),
		...(ownScripts.length
			? []
			: linked.map((bundle) => ({ value: linkedCollectionValue(bundle), label: bundle.name }))),
		...(list ? [] : [{ value: SAVED, label: t('modes.collection.saved') }])
	]);
	/** Each collection's scripts, as choices. */
	function optionsOf(collection: string): ScriptChoiceOption[] {
		if (collection === SAVED) return others;
		if (collection === OWN_SCRIPTS) return ownScripts;
		const linkedOne = linkedCollection(collection);
		if (linkedOne) return linkedOptions(linkedOne);
		const found = SCRIPT_COLLECTIONS.find((c) => c.id === collection);
		if (!found) return [];
		if (!('scripts' in found)) return editions;
		return collectionScripts(found).flatMap((s) => {
			const option = bundled.find((o) => o.value === collectionChoiceValue(s));
			return option ? [option] : [];
		});
	}
	/** The collection last chosen, kept while it holds the chosen script (one can be in two). */
	let pickedCollection = $state<string>();
	/** The script chosen when Saved was opened with none in it: it stays open until that changes. */
	let emptySavedOver = $state<ScriptChoice>();
	function collectionOf(choice: ScriptChoice): string {
		if (isEdition(choice)) return 'starter';
		if (ownScripts.some((o) => o.value === choice)) return OWN_SCRIPTS;
		if (choice.startsWith('collection:')) {
			return (
				SCRIPT_COLLECTIONS.find((c) => optionsOf(c.id).some((o) => o.value === choice))?.id ?? SAVED
			);
		}
		if (choice === OFFERED) {
			const from = linked.find((b) => linkedOptions(b).some((o) => o.value === choice));
			if (from) return linkedCollectionValue(from);
		}
		return SAVED;
	}
	/** A collection's script being fetched from its site: marked, with a spinner, until it is there. */
	let fetching = $state<ScriptChoice>();
	const shown = $derived(fetching ?? value);
	/** Chooses a script; one a collection links to is fetched first, unless another is chosen meanwhile. */
	function choose(next: ScriptChoice) {
		const script = linkedChoice(next);
		if (!script) {
			fetching = undefined;
			onChange(next);
			return;
		}
		fetching = next;
		void offer(async () => (await linkedOffer()).fetchLinkedChoice(script), next).finally(() => {
			if (fetching === next) fetching = undefined;
		});
	}
	/** Loaded when a script is first fetched, so New game opens without it. */
	const linkedOffer = () => import('./linked-offer.ts');
	async function offer(load: () => Promise<FetchedScript>, asked?: ScriptChoice) {
		try {
			const fetched = await load();
			if (asked !== fetching) return;
			await (await linkedOffer()).offerFetched(fetched);
			onChange(OFFERED);
		} catch (e) {
			// A script taken down or no connection is expected; anything else is a bug worth logging.
			if (!(e instanceof ScriptFetchError)) reportError(e, { area: 'scripts', notify: false });
			toast(t('scripts.linked.failed'), errorMessage(e));
		}
	}
	const collection = $derived(
		pickedCollection &&
			(optionsOf(pickedCollection).some((o) => o.value === shown) ||
				(pickedCollection === SAVED && others.length === 0 && emptySavedOver === value))
			? pickedCollection
			: collectionOf(value)
	);
	const scriptOptions = $derived(
		optionsOf(collection).map((o) => ({ value: o.value, label: o.label }))
	);
	function chooseCollection(next: string) {
		openCollection(next, undefined);
	}
	/** Opens a collection on the script last chosen in it, else its first. */
	function openCollection(next: string, last: ScriptChoice | undefined) {
		pickedCollection = next;
		emptySavedOver = value;
		const options = optionsOf(next);
		const script = options.find((o) => o.value === last) ?? options[0];
		if (script) choose(script.value);
	}

	// ── Collections or Custom, over the list ──
	const side = $derived(collection === SAVED ? 'custom' : 'collections');
	/** What each side last showed, so going back to it finds it as it was. */
	let lastCustom: ScriptChoice | undefined;
	let lastCollection: { id: string; script: ScriptChoice } | undefined;
	function chooseSide(next: 'collections' | 'custom') {
		if (next === side) return;
		if (next === 'custom') {
			lastCollection = { id: collection, script: value };
			return openCollection(SAVED, lastCustom);
		}
		lastCustom = value;
		const back = collectionOptions.some((o) => o.value === lastCollection?.id);
		openCollection(
			(back ? lastCollection?.id : undefined) ?? collectionOptions[0]?.value ?? 'starter',
			lastCollection?.script
		);
	}

	let importer = $state<ImportBox>();
	let importing = $state(false);
	let typed = $state('');
	async function bringIn(text: string) {
		if (!text.trim() || importing) return;
		await importer?.importText(text);
		// What can't be imported is in the box that opened, with the reason.
		typed = '';
	}
	/** A pasted link or JSON imports at once, with its line breaks, which the field would drop. */
	function onpaste(event: ClipboardEvent) {
		const text = event.clipboardData?.getData('text/plain') ?? '';
		if (!/^\s*(https?:\/\/|[[{])/i.test(text)) return;
		event.preventDefault();
		typed = text.trim();
		void bringIn(text);
	}
	function onsaved() {
		const saved = currentScript.saved;
		if (saved) picked(`recent:${saved.scriptId}`);
	}
	const custom = $derived(!isEdition(value));
	const known = $derived([...bundled, ...ownScripts, ...others]);
	const chosen = $derived(known.find((o) => o.value === value));
	const versioned = $derived(scriptVersions(known, chosen));
	// Every version its site publishes for a script saved from there, not only the saved
	// ones (Trevor, backlog L14: "a script with multiple versions shows only the saved
	// version"). A version not saved yet is loaded from BotC Scripts when picked.
	const site = $derived(siteScript(chosen?.source)?.ref);
	$effect(() => {
		const ref = site;
		if (ref) untrack(() => void siteVersions.load(ref));
	});
	const ONLINE = 'site-version:';
	const online = $derived(
		site
			? (siteVersions.get(site)?.versions ?? []).filter(
					(v) => !versioned.some((o) => o.version === v)
				)
			: []
	);
	const versions = $derived(
		[
			...versioned.map((o) => ({ value: o.value, version: o.version ?? '' })),
			...online.map((v) => ({ value: `${ONLINE}${v}`, version: v }))
		]
			.sort((a, b) => compareVersions(b.version, a.version))
			.map((o) => ({ value: o.value, label: t('player.version', { version: o.version }) }))
	);
	// A copy of a listed version shows as that version.
	const listedVersion = $derived(versioned.find((o) => o.version === chosen?.version)?.value);
	// A custom script without a version says N/A (Trevor, 2026-10-19), not "None".
	const NO_VERSION = '__no-version__';
	const noVersion = $derived(custom && chosen !== undefined && versions.length === 0);
	const versionOptions = $derived(
		noVersion ? [{ value: NO_VERSION, label: t('modes.scriptSearch.noVersion') }] : versions
	);
	const versionValue = $derived(noVersion ? NO_VERSION : listedVersion);
	/** A version from BotC Scripts is being fetched: the drop-down waits, with a spinner. */
	let loadingVersion = $state(false);
	const loading = $derived(loadingVersion || fetching !== undefined);
	async function chooseVersion(next: string) {
		if (next === NO_VERSION) return;
		if (!next.startsWith(ONLINE) || !site) return onChange(next);
		const version = next.slice(ONLINE.length);
		loadingVersion = true;
		try {
			const { fetchLinkTarget } = await import('#lib/features/scripts/fetch-script.ts');
			// A collection's script stays in its collection, unsaved, whichever version is chosen.
			if (linkedCollection(collection)) {
				const target = siteTarget(site, version);
				return await offer(() => fetchLinkTarget(target, ''));
			}
			const fetched = await fetchLinkTarget(siteTarget(site, version), '');
			const script = loadScript(JSON.parse(fetched.text), await loadOfficialData()).script;
			if (!script) throw new Error(`version ${version} could not be loaded`);
			await chooseScript(script, fetched.source);
			const saved = currentScript.saved;
			if (saved) onChange(`recent:${saved.scriptId}`);
		} catch (e) {
			reportError(e, { area: 'scripts' });
		} finally {
			loadingVersion = false;
		}
	}
	// The chosen script's source page opens from here (Trevor, 2026-10-22).
	const shownSource = $derived(custom ? chosen?.source : undefined);
	let sheetOpen = $state(false);
	/** Custom lists this device's scripts itself, so its search starts online. */
	let sheetOnline = $state(false);
	function findScripts(online: boolean) {
		sheetOnline = online;
		sheetOpen = true;
	}
	function picked(choice: ScriptChoice) {
		pickedCollection = undefined;
		onChange(choice);
	}
</script>

{#snippet collectionSelect()}
	<Select
		label={t('modes.collection.label')}
		value={collection}
		options={collectionOptions}
		onChange={chooseCollection}
		action={{
			value: '__find__',
			label: t('modes.collection.findMore'),
			run: () => findScripts(false)
		}}
		testid="script-collection"
	/>
{/snippet}

<div class="picker">
	{#if list}
		<!-- eslint-disable-next-line grim/dropdown-choice -- Trevor picked this pill, 2026-12-22 (option B) -->
		<ChoiceGroup
			label={t('modes.scriptSide.label')}
			hideLabel
			layout="joined"
			value={side}
			options={[
				{ value: 'collections' as const, label: t('modes.scriptSide.collections') },
				{ value: 'custom' as const, label: t('modes.scriptSide.custom') }
			]}
			onChange={chooseSide}
			testid="script-side"
		/>
		{#if side === 'custom'}
			<div class="import">
				<TextField
					label={t('scripts.import.label')}
					bind:value={typed}
					placeholder="https://"
					inputmode="url"
					enterkeyhint="go"
					spellcheck={false}
					disabled={importing}
					{onpaste}
					oncommit={() => void bringIn(typed)}
					testid="script-import"
				/>
				<IconButton
					icon="uploadFile"
					label={t('scripts.picker.file')}
					disabled={importing}
					onclick={() => importer?.upload()}
				/>
				<IconButton
					icon="photo"
					label={t('scripts.picker.photo')}
					disabled={importing}
					onclick={() => importer?.takePhoto()}
				/>
				<IconButton
					icon="search"
					label={t('modes.scriptSide.online')}
					aria-haspopup="dialog"
					onclick={() => findScripts(true)}
				/>
			</div>
		{:else}
			{@render collectionSelect()}
		{/if}
		<div class="list">
			<ChoiceGroup
				{label}
				hideLabel
				layout="list"
				testid="script-list"
				none={{ icon: 'script', text: t('none.scripts') }}
				value={scriptOptions.some((o) => o.value === shown) ? shown : ''}
				options={scriptOptions}
				onChange={(v) => {
					pickedCollection = collection;
					choose(v);
				}}
			>
				{#snippet item(option)}
					<!-- The chosen line names the chosen script, as the drop-down did. -->
					<span data-testid={option.value === shown ? 'script-choice' : undefined}
						>{option.label}</span
					>
				{/snippet}
			</ChoiceGroup>
		</div>
	{:else}
		<div class="lists">
			{@render collectionSelect()}
			<Select
				{label}
				value={scriptOptions.some((o) => o.value === shown) ? shown : undefined}
				options={scriptOptions}
				onChange={(v) => {
					pickedCollection = collection;
					choose(v);
				}}
				placeholder={t('common.none')}
				disabled={scriptOptions.length === 0}
				testid="script-choice"
			/>
		</div>
	{/if}
	<div class="chosen" data-testid="chosen-script">
		<span class="version" class:hidden={!custom} inert={!custom}>
			<Select
				label={t('modes.scriptSearch.version')}
				hideLabel
				value={versionValue}
				options={versionOptions}
				onChange={(v) => void chooseVersion(v)}
				disabled={!custom || versions.length < 2 || loading}
			/>
			<!-- Over the drop-down's own caret, so nothing moves while it loads. -->
			{#if loading}<span class="version-loading"
					><Spinner label={t('modes.scriptSearch.loadingVersion')} testid="version-loading" /></span
				>{/if}
		</span>
		<ScriptByline author={chosen?.author} inline />
		<span class="source">
			<ScriptSourceButton
				page={shownSource && sourcePage(shownSource)}
				source={shownSource && describeSource(shownSource)}
			/>
		</span>
	</div>
</div>

<LazyDialog
	load={() => import('./ScriptChooser.svelte')}
	bind:open={sheetOpen}
	{value}
	online={sheetOnline}
	onpick={picked}
	{onimported}
/>
{#if list}
	<ImportBox
		bind:this={importer}
		bind:busy={importing}
		button={false}
		{onsaved}
		onadded={onimported}
	/>
{/if}

<style>
	.picker {
		display: grid;
		gap: var(--space-2);
		min-width: 0;
	}
	/* Collection and Script side by side, each half the row. */
	.lists {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-2);
		min-width: 0;
	}
	/* Four and a half lines, so a longer list shows it scrolls; the same height for every
	   collection, so nothing under it moves. */
	.list {
		--choice-list-height: calc(4.5 * (var(--tap-target) + 1px));
		min-width: 0;
	}
	/* In the Collection drop-down's place and height: the field, then three icon buttons. */
	.import {
		display: grid;
		grid-template-columns: minmax(0, 1fr) repeat(3, auto);
		align-items: end;
		gap: var(--space-1);
		min-width: 0;
	}
	/* The drop-down's own space under its label, so the two sides are the same height. */
	.import > :global(.text-field) {
		gap: var(--space-2);
	}
	.hidden {
		visibility: hidden;
	}
	.chosen {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
	}
	.version {
		position: relative;
		flex: 0 0 auto;
		width: calc(9 * var(--u));
	}
	.version-loading {
		position: absolute;
		inset-block: 0;
		right: var(--space-2);
		display: grid;
		place-items: center;
		padding-inline: var(--space-1);
		background: var(--choice-background);
		font-size: 1.25rem;
		pointer-events: none;
	}
	.source {
		margin-inline-start: auto;
	}
</style>
