<script lang="ts" module>
	import type { SavedCharacter } from '#lib/features/character-builder/saved-characters.ts';
	import type { CharacterCollection } from './library-collections.ts';
	import type { ScriptRow as PickedScript } from './ScriptPane.svelte';

	/** An item tapped in a picking browser, looked up for the caller. */
	export type LibraryPick =
		| { kind: 'script'; script: PickedScript }
		| { kind: 'character'; saved: SavedCharacter }
		| { kind: 'collection'; collection: CharacterCollection };
</script>

<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { foldForSearch } from '#lib/core/text/fold.ts';
	import SectionStack from '#lib/ui/layout/SectionStack.svelte';
	import { onMount } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { profileScripts } from '#lib/features/account/profile-scripts.svelte.ts';
	import { savedCharacters } from '#lib/features/character-builder/stores.svelte.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import CampaignScripts from '#lib/features/modes/CampaignScripts.svelte';
	import { fieldsFromEntry, previewCharacter } from '#lib/core/rules/character-builder.ts';
	import type { Character, GameData } from '#lib/core/data/index.ts';
	import { recentScripts, restoreScripts } from '#lib/features/scripts/current-script.svelte.ts';
	import { describeSource } from '#lib/features/scripts/saved-scripts.ts';
	import {
		localListings,
		profileProvider,
		recentProvider
	} from '#lib/features/scripts/script-providers.ts';
	import type { Shareable } from '#lib/features/scripts/share-codes.ts';
	import { readStored, writeStored } from '#lib/ui/stored.ts';
	import DataTable, { type DataColumn, type DataSort } from '#lib/ui/table/DataTable.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import CharacterPane from './CharacterPane.svelte';
	import CollectionPane from './CollectionPane.svelte';
	import StorePane from './StorePane.svelte';
	import { itemJson, storeItemAt, storeItems } from './item-files.ts';
	import { characterArt } from '#lib/features/art/art-packs.svelte.ts';
	import FolderBar from './FolderBar.svelte';
	import FolderNameDialog from './FolderNameDialog.svelte';
	import ItemPane, { setLibraryPick, setLibraryWindow } from './ItemPane.svelte';
	import LibrarySidebar, { type Place } from './LibrarySidebar.svelte';
	import NameDialog from './NameDialog.svelte';
	import { timestampName } from '#lib/core/timestamp-name.ts';
	import ScriptPane, { type ScriptRow } from './ScriptPane.svelte';
	import type { DragSource } from './drag-to-folder.ts';
	import LibraryCell, { type ColumnId, type Row, type RowKind } from './LibraryCell.svelte';
	import { characterCollections } from './library-collections.svelte.ts';
	import { downloadJson, fileNameFor } from '#lib/ui/download.ts';
	import {
		characterKey,
		collectionKey,
		folderSize,
		isBrowsing,
		itemsShown,
		type ItemKind,
		type KindFilter,
		type LibraryItem
	} from './library-items.ts';
	import {
		byName,
		childFolders,
		folderMoveProblem,
		folderPath,
		freeName,
		libraryKey,
		siblings
	} from './library-labels.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { libraryLabels } from './library-labels.svelte.ts';

	/**
	 * Everything the user has kept, held like files in a file manager (Trevor, 2026-10-18): a
	 * sidebar of folders, kinds and tags; a table of what the open folder holds, each row
	 * draggable onto a folder; and the open item in a pane to the right. Scripts are read from
	 * the Scripts feature's stores and characters from the Character builder's; nothing is
	 * copied. Custom info tokens live on the Info tokens page only (Trevor, 2026-10-17).
	 *
	 * The Library page, and a picker elsewhere (Trevor, 2026-10-18: the Script builder's
	 * "Open a saved script" opens the file manager in a modal): `kind` keeps it to one kind of
	 * item, without the Kinds list, Campaigns or a Kind column, and `onpick` gets the tapped
	 * item instead of the pane. With Preview on, a tap shows the item beside the list and the
	 * pane's `pickLabel` button (or a double-click) hands it over.
	 */
	interface Props {
		/** Only this kind of item. */
		kind?: ItemKind;
		/** Tapping an item (with Preview off) hands it here instead of opening it in the pane. */
		onpick?: (pick: LibraryPick) => void;
		/** The previewed item's button that hands it to `onpick`. */
		pickLabel?: string;
	}

	let { kind: onlyKind, onpick, pickLabel }: Props = $props();

	let data = $state.raw<GameData>();

	onMount(() => {
		void restoreScripts();
		void characterArt.load();
		loadOfficialData().then(
			(d) => (data = d),
			(e) => reportError(e, { area: 'library', notify: false })
		);
	});

	// A signed-in user's profile scripts are theirs too (fetched once; the Account page refreshes).
	$effect(() => {
		if (account.user && profileScripts.status === 'idle') void profileScripts.refresh();
	});

	/** The sidebar sits beside the list; below this it folds above it. */
	const sided = new MediaQuery('min-width: 40rem', true);
	/** The open item sits beside the list; below this it fills the screen. */
	const roomy = new MediaQuery('min-width: 75rem', true);

	/**
	 * Preview (Trevor, 2026-10-18): on, the open item shows beside the list; off, the list takes
	 * the room and an item opens in a window over the page. Remembered on this device. Where
	 * nothing fits beside the list, items always open in a window, so the Library's button
	 * rests; a picker previews too.
	 */
	const PREVIEW_KEY = 'grim-games:library-preview';
	let preview = $state(readStored<boolean>(PREVIEW_KEY) !== false);
	const previewing = $derived(roomy.current && preview);
	/** Whether the item shows beside the list now (the Preview button's pressed state). */
	export function isPreviewing() {
		return previewing;
	}
	/** Whether there is room for Preview at all. */
	export function canPreview() {
		return roomy.current;
	}
	export function togglePreview() {
		preview = !preview;
		writeStored(PREVIEW_KEY, preview);
		// The previewed item goes with the preview rather than jumping into a window.
		if (!preview) openKey = undefined;
	}

	// ---- What the Library holds ----

	const scripts = $derived.by<(ScriptRow & { haystack: string })[]>(() => {
		if (!data) return [];
		const profile = account.user ? profileScripts.list : [];
		return localListings(
			{
				data,
				recent: recentScripts.list,
				profile,
				describe: describeSource
			},
			[recentProvider, profileProvider]
		).flatMap((listing) => {
			const identity = listing.identity;
			if (!identity) return [];
			const shareable: Shareable | undefined =
				listing.saved ??
				(listing.target.kind === 'json'
					? { json: listing.target.json, source: listing.target.source }
					: undefined);
			if (!shareable) return [];
			const key = libraryKey(identity);
			// Renamed in the Library: shown by that name, found by both (Trevor, 2026-10-18).
			const renamed = libraryLabels.for(key).name;
			const shown = renamed ? { ...listing, row: { ...listing.row, name: renamed } } : listing;
			const haystack = renamed
				? `${listing.row.haystack} ${foldForSearch(renamed)}`
				: listing.row.haystack;
			return [{ key, haystack, listing: shown, ownName: listing.row.name, shareable }];
		});
	});

	const characters = $derived(
		savedCharacters.list.map((saved) => {
			const fields = fieldsFromEntry(saved.entry);
			return { saved, fields, character: previewCharacter(fields) };
		})
	);

	interface Item extends LibraryItem {
		/** One muted line under the name. */
		sub: string;
		/** Characters: shown as a badge (names always show as badges). */
		character?: Character;
	}

	const allItems = $derived<Item[]>([
		...scripts.map((s) => ({
			key: s.key,
			kind: 'script' as const,
			name: s.listing.row.name,
			haystack: s.haystack,
			sub: s.listing.row.author
		})),
		...characters.map(({ saved, fields, character }) => ({
			key: characterKey(saved.savedId),
			kind: 'character' as const,
			name: fields.name,
			haystack: foldForSearch(`${fields.name} ${fields.ability}`),
			// The character type, as the character's own details name it.
			sub: fields.team[0].toUpperCase() + fields.team.slice(1),
			character
		})),
		...characterCollections.list.map((c) => ({
			key: collectionKey(c.id),
			kind: 'collection' as const,
			name: c.name,
			haystack: foldForSearch(c.name),
			sub: t('library.characterCount', { count: c.characters.length })
		})),
		...storeItems()
	]);

	const items = $derived(onlyKind ? allItems.filter((item) => item.kind === onlyKind) : allItems);

	// ---- Where the list is: folder, kind, tags, search ----

	let place = $state<Place>('files');
	/** The open folder; the top level when none. */
	let currentFolder = $state<string>();
	let chosenKind = $state<KindFilter>('all');
	const kind = $derived<KindFilter>(onlyKind ?? chosenKind);
	let tagFilter = $state<string[]>([]);
	let term = $state('');

	const labels = $derived(libraryLabels.state);
	// A tag deleted elsewhere drops out of the filter.
	const activeTags = $derived(tagFilter.filter((id) => labels.tags.some((tag) => tag.id === id)));
	// A folder deleted elsewhere: back to the top level.
	const folder = $derived(
		currentFolder && labels.folders.some((f) => f.id === currentFolder) ? currentFolder : undefined
	);
	const filter = $derived({ folder, kind, tags: activeTags, term });
	const browsing = $derived(isBrowsing(filter));

	/** A folder's whole path, so folders of the same name in different places differ. */
	const folderName = (id: string | undefined) =>
		folderPath(labels, id)
			.map((f) => f.name)
			.join(' / ');
	const tagNames = (ids: readonly string[]) =>
		byName(labels.tags)
			.filter((tag) => ids.includes(tag.id))
			.map((tag) => tag.name);

	// ---- The table ----

	let sort = $state<DataSort<ColumnId> | undefined>();

	const kindName = (k: RowKind) => t(`library.kindName.${k}`);
	const folderOf = (row: Row) =>
		row.kind === 'folder'
			? folderName(labels.folders.find((f) => f.id === row.folderId)?.parent)
			: folderName(libraryLabels.for(row.key).folder);

	const rows = $derived.by<Row[]>(() => {
		// Folders first, as a file manager lists them; only while browsing one folder.
		const folders: Row[] = browsing
			? childFolders(labels, folder).map((f) => ({
					key: `folder:${f.id}`,
					kind: 'folder',
					name: f.name,
					sub: t('library.itemCount', { count: folderSize(items, labels, f.id) }),
					folderId: f.id
				}))
			: [];
		let shown: Row[] = itemsShown(items, labels, filter).map((item) => ({
			key: item.key,
			kind: item.kind,
			name: item.name,
			sub: item.sub,
			character: item.character
		}));
		if (sort) {
			const { column, direction } = sort;
			const text = (row: Row) => {
				if (column === 'kind') return kindName(row.kind);
				if (column === 'folder') return folderOf(row);
				if (column === 'tags') return tagNames(libraryLabels.for(row.key).tags).join(', ');
				return row.name;
			};
			const sign = direction === 'ascending' ? 1 : -1;
			// Blank values sort last either way.
			shown = [...shown].sort((a, b) => {
				const x = text(a);
				const y = text(b);
				if (!x !== !y) return x ? -1 : 1;
				return sign * x.localeCompare(y, undefined, { sensitivity: 'base', numeric: true });
			});
		}
		return [...folders, ...shown];
	});

	function onSort(column: ColumnId) {
		sort =
			sort?.column !== column
				? { column, direction: 'ascending' }
				: sort.direction === 'ascending'
					? { column, direction: 'descending' }
					: undefined;
	}

	// Every column filters (Trevor, 2026-10-18), with the shared table's built-in filters.
	const allColumns = $derived<DataColumn<ColumnId, Row>[]>([
		{
			id: 'name',
			label: t('library.column.name'),
			sortable: true,
			flush: true,
			value: (row) => row.name
		},
		{
			id: 'kind',
			label: t('library.column.kind'),
			sortable: true,
			wide: true,
			width: '16%',
			value: (row) => kindName(row.kind)
		},
		{
			id: 'folder',
			label: t('library.column.folder'),
			sortable: true,
			wide: true,
			width: '24%',
			value: folderOf
		},
		{
			id: 'tags',
			label: t('library.column.tags'),
			sortable: true,
			wide: true,
			width: '24%',
			value: (row) => tagNames(libraryLabels.for(row.key).tags)
		}
	]);
	// One kind only: no Kind column, as every row would say the same.
	const columns = $derived(allColumns.filter((c) => !(onlyKind && c.id === 'kind')));

	// ---- Moving: drag a row onto a folder ----

	/** A drop onto a folder, from the table or the sidebar; a folder that can't go there stays. */
	function move(source: DragSource, target: string | undefined) {
		if (!source.folder) {
			libraryLabels.setFolder(source.id, target);
			return;
		}
		const problem = folderMoveProblem(labels, source.id, target);
		if (problem === 'inside') toast(t('library.moveInside', { name: source.label }));
		else if (problem === 'nameTaken') toast(t('library.moveNameTaken', { name: source.label }));
		else libraryLabels.moveFolder(source.id, target);
	}

	// ---- The open item ----

	let openKey = $state<string>();
	const openScript = $derived(scripts.find((s) => s.key === openKey));
	const openCharacter = $derived(
		characters.find(({ saved }) => characterKey(saved.savedId) === openKey)?.saved
	);
	const openCollection = $derived(
		characterCollections.list.find((c) => collectionKey(c.id) === openKey)
	);
	const openStore = $derived(storeItemAt(openKey));
	// Closing the pane, or the item going (deleted here or elsewhere), clears it.
	const paneOpen = {
		get open() {
			return !!(openScript || openCharacter || openCollection || openStore);
		},
		set open(value: boolean) {
			if (!value) openKey = undefined;
		}
	};

	/**
	 * The item in a window over the page (Trevor, 2026-10-18: "you should be able to click into
	 * a file to see its contents in a modal"), whether or not Preview is on. Closing the window
	 * keeps the item open in the preview.
	 */
	let windowOpen = $state(false);
	function openWindow(key: string) {
		openKey = key;
		windowOpen = true;
	}
	setLibraryWindow(() => (windowOpen = true));
	// A picker has no window: its previewed item is handed over instead.
	setLibraryPick({
		active: () => !!onpick,
		label: () => pickLabel ?? t('library.pick'),
		pick: () => pick(openKey)
	});
	const isOpen = (inline: boolean) => paneOpen.open && (inline || !previewing || windowOpen);
	function setOpen(inline: boolean, value: boolean) {
		if (!inline && previewing) windowOpen = value;
		else paneOpen.open = value;
	}
	$effect(() => {
		if (!paneOpen.open) windowOpen = false;
	});

	/**
	 * Like Finder (Trevor, 2026-10-18: "require double clicking to enter a folder or file"): one
	 * click or tap selects a row, and with Preview on a selected item shows beside the list; a
	 * double click or double tap (or Enter) opens it: a folder is entered, an item opens in a
	 * window, and a picker takes it. Timed here rather than with `dblclick`, so a double tap on a
	 * touchscreen opens the same way.
	 */
	const DOUBLE_MS = 450;
	let selectedKey = $state<string>();
	let lastTap: { key: string; at: number } | undefined;
	/** A selected folder row in the list as it stands (not one left behind in another folder). */
	const selectedFolder = $derived(rows.find((r) => r.key === selectedKey)?.folderId);

	// ---- Download (Trevor, 2026-10-22: "add a download button to the library") ----

	/** The selected row's file: a script in TPI's format, or another item's (item-files.ts). */
	const download = $derived.by(() => {
		const row = rows.find((r) => r.key === selectedKey);
		if (!row || row.kind === 'folder') return undefined;
		const json =
			row.kind === 'script'
				? scripts.find((s) => s.key === row.key)?.shareable.json
				: itemJson(row.key);
		return json === undefined ? undefined : { json, fileName: fileNameFor(row.name, row.kind) };
	});
	/** The Library page's window beside its sidebar fills the page (Page's `fill`). */
	const framed = $derived(sided.current && !onpick);
	export function fills() {
		return framed;
	}
	/** Whether the selected row can be saved as a file (the page's Download button). */
	export function canDownload() {
		return !!download;
	}
	export function downloadSelected() {
		if (download) downloadJson(download.fileName, download.json);
	}

	function tapRow(row: Row, event: MouseEvent) {
		const now = event.timeStamp;
		const double = lastTap?.key === row.key && now - lastTap.at < DOUBLE_MS;
		lastTap = double ? undefined : { key: row.key, at: now };
		if (double) activate(row);
		else select(row);
	}

	/**
	 * A double tap is two taps on one row with nothing between: a press anywhere else, or a key,
	 * starts over, so a row tapped, renamed and tapped again in quick succession is only selected.
	 */
	function breakDouble(event: Event) {
		if (!lastTap) return;
		const target = event.target instanceof Element ? event.target : null;
		if (
			event.type === 'keydown' ||
			target?.closest('[data-row-key]')?.getAttribute('data-row-key') !== lastTap.key
		)
			lastTap = undefined;
	}

	function select(row: Row) {
		selectedKey = row.key;
		if (row.kind !== 'folder' && previewing) openKey = row.key;
	}

	function rowKey(row: Row, event: KeyboardEvent) {
		if (event.key === 'Enter') {
			event.preventDefault();
			activate(row);
		} else if (event.key === 'F2' && row.folderId) {
			event.preventDefault();
			renameFolder(row.folderId);
		}
	}

	// ---- Renaming a folder from where it is listed (Trevor, 2026-10-18: "from outside the folder") ----

	let renaming = $state<string>();
	let renameOpen = $state(false);
	function renameFolder(id: string) {
		renaming = id;
		renameOpen = true;
	}

	function activate(row: Row) {
		selectedKey = row.key;
		if (row.kind === 'folder') {
			currentFolder = row.folderId;
			term = '';
		} else if (onpick) {
			pick(row.key);
		} else {
			openWindow(row.key);
		}
	}

	/** Hands the item to the picker's `onpick`. */
	function pick(key: string | undefined) {
		if (!onpick || !key) return;
		const script = scripts.find((s) => s.key === key);
		const saved = characters.find(({ saved }) => characterKey(saved.savedId) === key)?.saved;
		const collection = characterCollections.list.find((c) => collectionKey(c.id) === key);
		if (script) onpick({ kind: 'script', script });
		else if (saved) onpick({ kind: 'character', saved });
		else if (collection) onpick({ kind: 'collection', collection });
	}

	/** An item that changed kind opens as its new self. */
	function openItem(key: string) {
		openKey = key;
		selectedKey = key;
	}

	/**
	 * A script just added opens straight away, so its folder and tags can be set. Added while a
	 * folder is open, it goes in that folder, as a file saved there would.
	 */
	export function openAdded(key?: string) {
		if (key) return openNew(key);
		let newest: (typeof scripts)[number] | undefined;
		for (const row of scripts) {
			const used = row.listing.saved?.lastUsedAt ?? -1;
			if (used > (newest?.listing.saved?.lastUsedAt ?? -1)) newest = row;
		}
		if (newest) openNew(newest.key);
	}

	function openNew(key: string) {
		if (folder && !libraryLabels.for(key).folder) libraryLabels.setFolder(key, folder);
		openKey = key;
		selectedKey = key;
	}

	// ---- New folder, new collection ----

	/**
	 * A new folder is made at once, named "New folder" (numbered when taken) and selected, so
	 * Rename or F2 names it (Trevor, 2026-10-23: "just create, and name new folder").
	 */
	function newFolder() {
		const name = freeName(siblings(labels, 'folders', folder), t('library.newFolder'));
		const id = libraryLabels.add('folders', name, folder);
		if (id) selectedKey = `folder:${id}`;
	}
	let collectionNaming = $state(false);
	export function newCollection() {
		collectionNaming = true;
	}
	function addCollection(name: string) {
		const id = characterCollections.add(name);
		if (!id) return;
		if (folder) libraryLabels.setFolder(collectionKey(id), folder);
		openKey = collectionKey(id);
		selectedKey = collectionKey(id);
	}
</script>

<ErrorBoundary area="library">
	<div
		class="manager"
		class:sided={sided.current}
		class:roomy={previewing}
		class:picking={!!onpick}
		class:framed
	>
		{#if sided.current}
			<div class="side" data-own-scroll>{@render sidebar()}</div>
		{:else}
			<!-- On a phone the sidebar folds away under the toolbar, a line between them, folded at
			     first so the list shows first (Trevor, 2026-11-14: option A). -->
			<SectionStack edge>
				<PageSection
					title={t('library.navigation')}
					collapsible
					defaultOpen={false}
					storageKey="library-navigation"
				>
					{@render sidebar()}
				</PageSection>
			</SectionStack>
		{/if}

		<!-- One toolbar over the list (Trevor, 2026-10-18: the parts should feel connected). -->
		<div class="toolbar">
			<FolderBar
				bind:current={currentFolder}
				bind:term
				searching={!browsing || place === 'campaigns'}
				selected={selectedFolder}
			/>
		</div>

		<div class="files" data-own-scroll={framed ? '' : undefined}>
			{#if place === 'campaigns'}
				<CampaignScripts {data} {term} frameless={sided.current} />
			{:else}
				<div class="table" data-testid="library-table">
					<DataTable
						label={t('library.table')}
						{columns}
						{rows}
						key={(row) => row.key}
						{cell}
						{sort}
						{onSort}
						rowSelected={(row) => row.key === selectedKey}
						narrow="hide"
						pageSize={100}
						hideKey="library"
						empty={t('common.none')}
						frameless={sided.current}
						fill={framed}
					/>
				</div>
			{/if}
		</div>

		{#if previewing}
			<div class="pane">
				{@render pane(true)}
			</div>
		{/if}
	</div>
</ErrorBoundary>

<!-- The open item in a window: always without Preview, and from the preview when opened. -->
{#if !onpick && (!previewing || windowOpen)}
	{@render pane(false)}
{/if}

{#snippet sidebar()}
	<LibrarySidebar
		bind:current={currentFolder}
		bind:kind={chosenKind}
		kinds={!onlyKind}
		bind:place
		bind:tags={tagFilter}
		count={(f) => folderSize(items, labels, f)}
		onnewfolder={newFolder}
		onmove={move}
		onrename={renameFolder}
	/>
{/snippet}

{#snippet pane(inline: boolean)}
	{#if openScript}
		<ScriptPane
			bind:open={() => isOpen(inline), (v) => setOpen(inline, v)}
			row={openScript}
			{data}
			{inline}
			onchanged={openItem}
		/>
	{:else if openCharacter}
		<CharacterPane
			bind:open={() => isOpen(inline), (v) => setOpen(inline, v)}
			saved={openCharacter}
			{data}
			{inline}
			onchanged={openItem}
		/>
	{:else if openCollection}
		<CollectionPane
			bind:open={() => isOpen(inline), (v) => setOpen(inline, v)}
			collection={openCollection}
			{data}
			{inline}
			onchanged={openItem}
		/>
	{:else if openStore && openKey}
		<StorePane
			bind:open={() => isOpen(inline), (v) => setOpen(inline, v)}
			itemKey={openKey}
			{data}
			{inline}
		/>
	{:else if inline}
		<ItemPane title={t('library.pane')} inline><NoneState /></ItemPane>
	{/if}
{/snippet}

{#snippet cell(row: Row, column: DataColumn<ColumnId, Row>)}
	<LibraryCell
		{row}
		column={column.id}
		{browsing}
		where={folderOf(row)}
		kindName={kindName(row.kind)}
		tags={tagNames(libraryLabels.for(row.key).tags)}
		onTap={(e) => tapRow(row, e)}
		onKey={(e) => rowKey(row, e)}
		onMove={move}
	/>
{/snippet}

<svelte:window onpointerdowncapture={breakDouble} onkeydowncapture={breakDouble} />

<!-- The new folder isn't opened (Trevor, 2026-10-18); it is listed in the folder made in. -->
<FolderNameDialog bind:open={renameOpen} folder={renaming} />

<NameDialog
	bind:open={collectionNaming}
	title={t('library.newCollection')}
	blankName={timestampName}
	onsave={addCollection}
/>

<style>
	.manager {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
		align-items: start;
	}
	.toolbar {
		display: grid;
		gap: var(--space-2);
		min-width: 0;
	}
	/*
	 * Wider: one window, like a file manager (Trevor, 2026-10-18: the sidebar, list and pane
	 * felt like separate parts). One frame, columns split by lines, one toolbar across the list
	 * and pane, and the open item marked in the accent in the list and on the pane.
	 */
	.manager.sided {
		grid-template-columns: calc(16 * var(--u)) minmax(0, 1fr);
		grid-template-rows: auto 1fr;
		gap: 0;
		border: var(--card-border);
		border-radius: var(--card-radius);
		background: var(--card-background);
		overflow: clip;
	}
	.manager.sided.roomy {
		grid-template-columns: calc(16 * var(--u)) minmax(0, 1fr) minmax(0, 1fr);
	}
	.sided .side {
		grid-row: 1 / -1;
		padding: var(--space-3);
	}
	/* The sidebar's dividing line runs the window's full height on the list's side. */
	.sided .toolbar {
		grid-column: 2 / -1;
		padding: var(--space-2) var(--space-3);
		border-bottom: var(--card-border);
		border-inline-start: var(--card-border);
	}
	/* The table runs to the column's walls (Trevor, 2026-10-18: not a separate instance). */
	.sided .files {
		align-self: stretch;
		border-inline-start: var(--card-border);
	}
	.sided .pane {
		border-inline-start: var(--card-border);
	}
	/* The sidebar and pane stay in view beside the list, at the top of the screen (not in a
	   picker's dialog, which scrolls itself). */
	.manager:not(.picking) .side,
	.pane {
		position: sticky;
		top: calc(var(--app-top) + var(--space-2));
		max-height: calc(100dvh - var(--app-top) - var(--space-4));
		min-width: 0;
	}
	.side {
		overflow-y: auto;
	}
	.pane {
		display: grid;
		height: calc(100dvh - var(--app-top) - var(--space-4));
	}
	.files {
		display: grid;
		gap: var(--space-3);
		min-width: 0;
	}
	/* The scrollbar inside the Library, not down the screen's edge (Trevor, 2026-11-06): the
	   sidebar, list and pane each scroll in their own column under the toolbar. */
	.manager.framed {
		height: 100%;
		min-height: 0;
		grid-template-rows: auto minmax(0, 1fr);
	}
	.manager.framed .side,
	.manager.framed .pane {
		position: static;
		height: auto;
		max-height: none;
		min-height: 0;
		align-self: stretch;
	}
	.framed .files {
		grid-template-rows: minmax(0, 1fr);
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.framed .table {
		height: 100%;
	}
</style>
