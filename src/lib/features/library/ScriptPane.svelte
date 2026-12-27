<script lang="ts" module>
	import ScriptName from '#lib/features/scripts/ScriptName.svelte';
	import type { ScriptListing } from '#lib/features/scripts/script-providers.ts';
	import type { Shareable } from '#lib/features/scripts/share-codes.ts';

	export interface ScriptRow {
		key: string;
		/** Shown by its Library name when renamed there. */
		listing: ScriptListing;
		/** The script's own name, from the script itself. */
		ownName: string;
		shareable: Shareable;
	}
</script>

<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { profileScripts } from '#lib/features/account/profile-scripts.svelte.ts';
	import { libraryConnectors } from '#lib/features/scripts/library-connectors.svelte.ts';
	import { siteScript } from '#lib/features/scripts/site-versions.svelte.ts';
	import { canBeOnline, type ProfileScript } from '#lib/features/account/profile-scripts.ts';
	import type { MenuEntry } from '#lib/ui/primitives/Menu.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
	import {
		loadScript,
		loadScriptText,
		type GameData,
		type LoadedScript
	} from '#lib/core/data/index.ts';
	import { scriptGame } from '#lib/core/data/script-game.ts';
	import {
		chooseScript,
		currentScript,
		recentScripts
	} from '#lib/features/scripts/current-script.svelte.ts';
	import { fetchLinkTarget } from '#lib/features/scripts/fetch-script.ts';
	import { relaxJson } from '#lib/core/data/relaxed-json.ts';
	import {
		sameScript,
		type ScriptSource,
		type VariationOf
	} from '#lib/features/scripts/saved-scripts.ts';
	import { findSaved } from '#lib/features/scripts/script-providers.ts';
	import ScriptView from '#lib/features/scripts/ScriptView.svelte';
	import { shareTargetFor } from '#lib/features/scripts/share-codes.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { downloadJson, fileNameFor } from '#lib/ui/download.ts';
	import PublishDialog from '#lib/features/workshop/PublishDialog.svelte';
	import { entry, languagesEntry, rowMenu, type ItemActions } from './item-actions.ts';
	import ItemPane from './ItemPane.svelte';
	import LabelRows from './LabelRows.svelte';
	import NameDialog from './NameDialog.svelte';
	import { libraryKey, MAX_ITEM_NAME } from './library-labels.ts';
	import { libraryLabels } from './library-labels.svelte.ts';
	import VariationChanges from './VariationChanges.svelte';
	import ChangeKind from './ChangeKind.svelte';
	import ConvertScript from './ConvertScript.svelte';
	import { converts } from '#lib/core/converters/convert-script.ts';
	import { libraryConverters } from '#lib/features/converters/library-converters.svelte.ts';
	import { removeScript } from './remove-script.ts';

	/**
	 * A script in the Library's pane: Search's own script view (Trevor, 2026-10-17: "exact same
	 * info and style"), under the pane's own name and buttons (Trevor, 2026-12-23), and the
	 * Library's folder and tags as rows of its main info.
	 */
	interface Props {
		open?: boolean;
		row: ScriptRow;
		data: GameData | undefined;
		inline: boolean;
		/** The item it became, after Change kind. */
		onchanged?: (key: string) => void;
	}

	let { open = $bindable(false), row, data, inline, onchanged }: Props = $props();
	let changingKind = $state(false);
	let publishing = $state(false);
	let converting = $state(false);
	/** A converter in the Library knows its characters (Trevor, 2026-12-24). */
	const convertible = $derived(libraryConverters.list.some((c) => converts(c, row.shareable.json)));

	/** No game on this device has its characters. */
	const needsGame = $derived(!!data && !!loadScript(row.shareable.json, data).unknown);

	/**
	 * The version shown: the saved one, or another version on its site picked in the details
	 * (Trevor, 2026-10-17: a saved script still offers all its versions). Another version stays
	 * a preview until Save; the saved one stays in the Library either way.
	 */
	let viewed = $state.raw<ScriptListing>();
	/** Which script is open: the same one's row is made anew when the list is. */
	const openedKey = $derived(row.key);
	// Another script opened: what was shown for the last one no longer applies.
	$effect.pre(() => {
		void openedKey;
		viewed = undefined;
	});
	const viewingUnsaved = $derived(
		!!viewed && viewed.row.key !== row.listing.row.key && !findSaved(recentScripts.list, viewed)
	);
	let saving = $state(false);
	async function saveViewed() {
		const listing = viewed;
		if (!listing || listing.target.kind !== 'connector') return;
		saving = true;
		try {
			const fetched = await fetchLinkTarget(listing.target, '');
			const loaded = loadScriptText(relaxJson(fetched.text), await loadOfficialData()).script;
			if (loaded) await chooseScript(loaded, fetched.source);
		} catch (e) {
			reportError(e, { area: 'library' });
		} finally {
			saving = false;
		}
	}

	async function saveConverted(script: LoadedScript, source: ScriptSource) {
		await chooseScript(script, source);
		const saved = currentScript.saved;
		if (saved && saved.scriptId !== 'unsaved') onchanged?.(libraryKey({ json: saved.json }));
	}

	/** The Script builder opens a saved script from its id in the hash (never sent to the server). */
	function editInBuilder(scriptId: string) {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the path is resolved; only the hash is added
		void goto(`${resolve('/build-script')}#edit=${encodeURIComponent(scriptId)}`);
	}

	/**
	 * A script edited from another one says so (Trevor, 2026-10-17), with what changed. The
	 * Script builder stores the original on the saved script's source as `variationOf`.
	 */
	const variation = $derived.by((): VariationOf | undefined => {
		const source = row.listing.saved?.source;
		const of = source?.kind === 'built' ? source.variationOf : undefined;
		return of && Array.isArray(of.json) ? of : undefined;
	});
	let changesOpen = $state(false);

	/**
	 * The signed-in profile's copy, when it follows an online version: checking for and using a
	 * newer version, and unlinking, live here since the Account page left scripts to the Library.
	 */
	const profileEntry = $derived.by(() => {
		const identity = row.listing.identity;
		if (!account.user || !identity) return undefined;
		return profileScripts.list.find((e) => sameScript({ json: e.script.json }, identity));
	});
	/** The Workshop item it came from: a script's row is keyed by its content, not that. */
	const downloadedAs = $derived.by(() => {
		const source = row.listing.saved?.source;
		return source?.kind === 'workshop' ? source.id : undefined;
	});
	const online = $derived.by(() => {
		if (!profileEntry?.script.online) return false;
		const { source } = profileEntry.script;
		// A connector's site says nothing of newer versions unless the connector knows where to ask.
		if (source.kind !== 'connector') return canBeOnline(source);
		return source.id !== undefined
			? !!libraryConnectors.get(source.item)?.file.open
			: !!siteScript(source);
	});
	let newer = $state.raw<ProfileScript>();
	let busy = $state(false);
	$effect.pre(() => {
		void openedKey;
		newer = undefined;
	});

	async function profileAction(action: () => Promise<string | undefined>) {
		busy = true;
		try {
			const said = await action();
			if (said) toast(said);
		} catch (e) {
			toast(e instanceof Error ? e.message : String(e));
		} finally {
			busy = false;
		}
	}

	const checkForUpdate = () =>
		profileAction(async () => {
			if (!profileEntry) return;
			newer = await profileScripts.checkForUpdate(profileEntry);
			return newer ? undefined : t('account.scripts.latest');
		});
	const useNewer = () =>
		profileAction(async () => {
			if (!profileEntry || !newer) return;
			await profileScripts.applyUpdate(profileEntry, newer);
			newer = undefined;
			return t('account.scripts.updated');
		});
	const unlink = () =>
		profileAction(async () => {
			if (!profileEntry) return;
			await profileScripts.unlink(profileEntry);
			newer = undefined;
			return t('account.scripts.unlinked');
		});

	let renaming = $state(false);
	/** Its own name again clears the Library name. */
	function rename(name: string) {
		libraryLabels.setName(row.key, name.trim() === row.ownName ? '' : name);
	}

	let removing = $state(false);
	async function remove() {
		// Read before closing: closing unmounts this pane.
		const listing = row.listing;
		open = false;
		try {
			await removeScript(listing);
		} catch (e) {
			reportError(e, { area: 'library' });
		}
	}

	const shareable = $derived(row.shareable);
	// Any saved script opens in the Script builder (Trevor, 2026-10-17); a profile-only script
	// has no copy on this device yet, so Edit stays there but disabled.
	const editable = $derived(row.listing.saved);

	/** The script view, which plays, prints and shares what it shows. */
	let view = $state<ScriptView>();
	const forRow = !!rowMenu();
	const playable = $derived(view?.playable() ?? false);
	const play = $derived(entry('play', () => void view?.play(), !playable));
	/** A copy that follows an online version: check for a newer one, take it, or stop following. */
	const following = $derived.by((): MenuEntry[] => {
		if (!online) return [];
		const update: MenuEntry = newer
			? {
					value: 'update',
					label: t('account.scripts.update'),
					icon: 'download',
					disabled: busy,
					onSelect: () => void useNewer()
				}
			: {
					value: 'check',
					label: t('account.scripts.check'),
					icon: 'refresh',
					disabled: busy,
					onSelect: () => void checkForUpdate()
				};
		return [
			update,
			{
				value: 'unlink',
				label: t('account.scripts.unlink'),
				icon: 'unlink',
				disabled: busy,
				onSelect: () => void unlink()
			}
		];
	});
	const actions = $derived.by((): ItemActions => {
		const edit = entry(
			'edit',
			() => editable && editInBuilder(editable.scriptId),
			!editable || viewingUnsaved
		);
		const print = entry('print', () => view?.print(), !playable);
		const share = entry('share', () => view?.share(), !playable);
		// Another version is only looked at until it is saved, so the Library's own actions, Delete
		// above all, wait until what is shown is in the Library (Trevor, 2026-10-18).
		if (viewingUnsaved) {
			const save: MenuEntry = {
				value: 'save',
				label: t('scripts.picker.save'),
				icon: 'save',
				disabled: saving,
				onSelect: () => void saveViewed()
			};
			return { main: save, edit, more: [play, print, share] };
		}
		const convert: MenuEntry[] = convertible
			? [
					{
						value: 'convert',
						label: t('converters.action'),
						icon: 'convert',
						onSelect: () => (converting = true)
					}
				]
			: [];
		return {
			// One for a game this device doesn't have can be converted, not played.
			main: needsGame ? (convert[0] ?? play) : play,
			edit: needsGame ? { ...edit, disabled: true } : edit,
			more: [
				entry('rename', () => (renaming = true)),
				print,
				share,
				entry('download', () =>
					downloadJson(fileNameFor(row.listing.row.name, 'script'), shareable.json)
				),
				entry('publish', () => (publishing = true), !editable || Boolean(editable.edition)),
				languagesEntry(row.key, !editable || Boolean(editable.edition)),
				entry('changeKind', () => (changingKind = true)),
				...(needsGame ? [] : convert),
				...following,
				{
					value: 'report',
					label: t('shell.submitFeedback'),
					icon: 'report',
					disabled: !playable,
					onSelect: () => view?.report()
				},
				entry('delete', () => (removing = true))
			]
		};
	});
</script>

<ItemPane bind:open title={row.listing.row.name || t('common.none')} {inline} {actions}>
	{#snippet heading()}<ScriptName
			name={row.listing.row.name}
			logo={row.listing.row.logo}
			size="title"
			as="span"
		/>{/snippet}
	{#key row.key}
		<ScriptView
			listing={row.listing}
			{data}
			share={row.listing.saved ? undefined : () => shareTargetFor(shareable, location.origin)}
			labels={labelRows}
			busy={saving}
			onshown={(listing) => (viewed = listing)}
			show="details"
			bind:this={view}
		/>
	{/key}
</ItemPane>

<!-- For a row's ⋯ the pane isn't drawn, but Play, Print and Share still work. -->
{#if forRow}
	{#key row.key}
		<ScriptView
			listing={row.listing}
			{data}
			share={row.listing.saved ? undefined : () => shareTargetFor(shareable, location.origin)}
			show="nothing"
			bind:this={view}
		/>
	{/key}
{/if}

{#if publishing && editable}
	<PublishDialog
		bind:open={publishing}
		kind="script"
		itemKey={row.key}
		file={editable.json}
		name={editable.name}
		game={scriptGame(editable.json) ?? MAIN_GAME.id}
		from={downloadedAs}
	/>
{/if}

{#snippet labelRows()}
	{#if variation}
		<dt class="term">{t('library.variationOf')}</dt>
		<dd class="value variation" data-testid="variation-of">
			<span>{variation.name || t('common.none')}</span>
			<Button icon="history" onclick={() => (changesOpen = true)}>{t('library.whatChanged')}</Button
			>
		</dd>
	{/if}
	<LabelRows itemKey={row.key} />
{/snippet}

<ChangeKind bind:open={changingKind} item={{ kind: 'script', row }} {data} {onchanged} />

{#if converting}
	<ConvertScript
		bind:open={converting}
		name={row.listing.row.name}
		json={row.shareable.json}
		source={row.shareable.source}
		{data}
		onconverted={(script, source) => void saveConverted(script, source)}
	/>
{/if}

<NameDialog
	bind:open={renaming}
	title={t('library.renameScript')}
	initial={row.listing.row.name}
	maxlength={MAX_ITEM_NAME}
	blankName={() => row.ownName}
	onsave={rename}
/>

<ConfirmDialog
	bind:open={removing}
	title={t('library.removeConfirm')}
	danger
	onConfirm={() => void remove()}
>
	<p>{t('library.removeBody', { name: row.listing.row.name || t('common.none') })}</p>
</ConfirmDialog>

{#if variation && row.listing.saved}
	<VariationChanges
		bind:open={changesOpen}
		original={variation.json}
		variation={row.listing.saved.json}
		{data}
	/>
{/if}

<style>
	.term {
		color: var(--on-surface-muted);
	}
	.value {
		margin: 0;
		min-width: 0;
	}
	.variation {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
</style>
