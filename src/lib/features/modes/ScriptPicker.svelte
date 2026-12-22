<script lang="ts">
	import { untrack } from 'svelte';
	import {
		collectionGame,
		collectionScripts,
		editionWikiUrl,
		loadScript,
		OFFICIAL_EDITIONS,
		SCRIPT_COLLECTIONS
	} from '#lib/core/data/index.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import ScriptByline from '#lib/features/player/ScriptByline.svelte';
	import ScriptSourceButton from '#lib/features/scripts/ScriptSourceButton.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Spinner from '#lib/ui/primitives/Spinner.svelte';
	import { chooseScript, currentScript } from '#lib/features/scripts/current-script.svelte.ts';
	import { describeSource, sourcePage } from '#lib/features/scripts/saved-scripts.ts';
	import { botcVersions } from '#lib/features/scripts/botc-versions.svelte.ts';
	import { compareVersions } from '#lib/features/scripts/botcscripts-api.ts';
	import { fetchLinkTarget } from '#lib/features/scripts/fetch-script.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ScriptChooser from './ScriptChooser.svelte';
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
		 * 2026-12-17); Saved stays in every game. Left out, every collection.
		 */
		game?: string;
		/**
		 * The scripts as a list under the Collection drop-down, in place of a second drop-down
		 * (New game, Trevor 2026-12-17: "script becomes a list, because it gets previewed next
		 * to it").
		 */
		list?: boolean;
	}

	let { label, value, onChange, game, list = false }: Props = $props();

	const editions = OFFICIAL_EDITIONS.map((e) => ({ value: e.id as ScriptChoice, label: e.name }));
	const isEdition = (v: ScriptChoice) => editions.some((e) => e.value === v);

	/**
	 * A collection, then a script in it (Trevor, 2026-12-16, option B of "Script collections"):
	 * two drop-downs side by side, in place of Official or Custom. Starter holds the three
	 * editions, Saved this device's and the account's scripts; the Collection list ends with
	 * Find more scripts, which opens the Choose a script sheet.
	 */
	const SAVED = 'saved';
	const OWN_SCRIPTS = 'own';
	const ownGame = $derived(ownGameFile(game ?? ''));
	const ownScripts = $derived(ownGame ? ownGameScripts(ownGame) : []);
	const others = $derived(searchableScripts());
	const bundled = collectionChoices();
	const collectionOptions = $derived([
		...SCRIPT_COLLECTIONS.filter((c) => game === undefined || collectionGame(c) === game).map(
			(c) => ({
				value: c.id,
				label: t(`modes.collection.${c.id}`)
			})
		),
		// A game of one's own comes with its own scripts, under its name.
		...(ownScripts.length ? [{ value: OWN_SCRIPTS, label: ownGame?.name ?? '' }] : []),
		{ value: SAVED, label: t('modes.collection.saved') }
	]);
	/** Each collection's scripts, as choices. */
	function optionsOf(collection: string): ScriptChoiceOption[] {
		if (collection === SAVED) return others;
		if (collection === OWN_SCRIPTS) return ownScripts;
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
	function collectionOf(choice: ScriptChoice): string {
		if (isEdition(choice)) return 'starter';
		if (ownScripts.some((o) => o.value === choice)) return OWN_SCRIPTS;
		if (choice.startsWith('collection:')) {
			return (
				SCRIPT_COLLECTIONS.find((c) => optionsOf(c.id).some((o) => o.value === choice))?.id ?? SAVED
			);
		}
		return SAVED;
	}
	const collection = $derived(
		pickedCollection &&
			(optionsOf(pickedCollection).some((o) => o.value === value) ||
				(pickedCollection === SAVED && others.length === 0))
			? pickedCollection
			: collectionOf(value)
	);
	const scriptOptions = $derived(
		optionsOf(collection).map((o) => ({ value: o.value, label: o.label }))
	);
	function chooseCollection(next: string) {
		pickedCollection = next;
		const first = optionsOf(next)[0];
		if (first) onChange(first.value);
	}
	const custom = $derived(!isEdition(value));
	const known = $derived([...bundled, ...ownScripts, ...others]);
	const chosen = $derived(known.find((o) => o.value === value));
	const versioned = $derived(scriptVersions(known, chosen));
	// Every version BotC Scripts publishes for a script saved from there, not only the saved
	// ones (Trevor, backlog L14: "a script with multiple versions shows only the saved
	// version"). A version not saved yet is loaded from BotC Scripts when picked.
	const botc = $derived(chosen?.source?.kind === 'botcscripts' ? chosen.source : undefined);
	$effect(() => {
		const id = botc?.scriptId;
		if (id !== undefined) untrack(() => void botcVersions.load(id));
	});
	const ONLINE = 'botc-version:';
	const online = $derived(
		botc
			? (botcVersions.get(botc.scriptId)?.versions ?? []).filter(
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
	async function chooseVersion(next: string) {
		if (next === NO_VERSION) return;
		if (!next.startsWith(ONLINE) || !botc) return onChange(next);
		const version = next.slice(ONLINE.length);
		loadingVersion = true;
		try {
			const fetched = await fetchLinkTarget(
				{ kind: 'botcscripts', ref: { kind: 'script', scriptId: botc.scriptId, version } },
				''
			);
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
			run: () => (sheetOpen = true)
		}}
		testid="script-collection"
	/>
{/snippet}

<div class="picker">
	{#if list}
		{@render collectionSelect()}
		<div class="list">
			<ChoiceGroup
				{label}
				hideLabel
				layout="list"
				testid="script-list"
				value={scriptOptions.some((o) => o.value === value) ? value : ''}
				options={scriptOptions}
				onChange={(v) => {
					pickedCollection = collection;
					onChange(v);
				}}
			>
				{#snippet item(option)}
					<!-- The chosen line names the chosen script, as the drop-down did. -->
					<span data-testid={option.value === value ? 'script-choice' : undefined}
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
				value={scriptOptions.some((o) => o.value === value) ? value : undefined}
				options={scriptOptions}
				onChange={(v) => {
					pickedCollection = collection;
					onChange(v);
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
				disabled={!custom || versions.length < 2 || loadingVersion}
			/>
			<!-- Over the drop-down's own caret, so nothing moves while it loads. -->
			{#if loadingVersion}<span class="version-loading"
					><Spinner label={t('modes.scriptSearch.loadingVersion')} testid="version-loading" /></span
				>{/if}
		</span>
		<ScriptByline author={chosen?.author} inline />
		<span class="source">
			<ScriptSourceButton
				page={custom ? shownSource && sourcePage(shownSource) : editionWikiUrl(value)}
				source={shownSource && describeSource(shownSource)}
			/>
		</span>
	</div>
</div>

<ScriptChooser bind:open={sheetOpen} {value} onpick={picked} />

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
