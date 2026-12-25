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
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { onMount } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { profileScripts } from '#lib/features/account/profile-scripts.svelte.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import CampaignScripts from '#lib/features/modes/CampaignScripts.svelte';
	import type { GameData } from '#lib/core/data/index.ts';
	import { restoreScripts } from '#lib/features/scripts/current-script.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import type { MenuEntry } from '#lib/ui/primitives/Menu.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import { readStored, writeStored } from '#lib/ui/stored.ts';
	import DataTable, { type DataSort } from '#lib/ui/table/DataTable.svelte';
	import type { DataColumn } from '#lib/ui/table/data-column.ts';
	import { libraryBackgrounds } from '#lib/features/board/library-backgrounds.svelte.ts';
	import { nominationClocks } from '#lib/features/nomination-clock/nomination-clocks.svelte.ts';
	import { characterArt } from '#lib/features/art/art-packs.svelte.ts';
	import FolderBar from './FolderBar.svelte';
	import FolderActions from './FolderActions.svelte';
	import { entry, rowEntries, type ItemActions } from './item-actions.ts';
	import { setLibraryPick, setLibraryWindow } from './ItemPane.svelte';
	import KindSelect from './KindSelect.svelte';
	import type { Place } from './KindSelect.svelte';
	import LibrarySidebar from './LibrarySidebar.svelte';
	import NameDialog from './NameDialog.svelte';
	import { timestampName } from '#lib/core/timestamp-name.ts';
	import OpenedItem from './OpenedItem.svelte';
	import RowActions from './RowActions.svelte';
	import RowMenu from './RowMenu.svelte';
	import SelectedBar from './SelectedBar.svelte';
	import type { DragSource } from './drag-to-folder.ts';
	import LibraryCell, { type ColumnId, type Row, type RowKind } from './LibraryCell.svelte';
	import { libraryColumns } from './library-columns.ts';
	import { characterCollections } from './library-collections.svelte.ts';
	import { LibraryContents } from './library-contents.svelte.ts';
	import {
		collectionKey,
		folderSize,
		isBrowsing,
		itemsShown,
		type ItemKind,
		type KindFilter
	} from './library-items.ts';
	import {
		byName,
		childFolders,
		folderMoveProblem,
		folderPath,
		freeName,
		siblings
	} from './library-labels.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { libraryLabels } from './library-labels.svelte.ts';

	/**
	 * Everything the user has kept, held like files in a file manager (Trevor, 2026-10-18): a
	 * sidebar of folders, kinds and tags; a table of what the open folder holds, each row
	 * draggable onto a folder; and the open item in a pane to the right. One tap opens
	 * a folder or an item, and a row's ⋯ has everything else (Trevor, 2026-12-23: option A).
	 * What it lists is library-contents.svelte.ts. Custom info tokens live on the Info tokens page only (Trevor, 2026-10-17).
	 *
	 * The Library page, and a picker elsewhere (Trevor, 2026-10-18: the Script builder's
	 * "Open a saved script" opens the file manager in a modal): `kind` keeps it to one kind of
	 * item, without the Kinds list, Campaigns or a Kind column, and `onpick` gets the tapped
	 * item instead of the pane. With Preview on, a tap shows the item beside the list and the
	 * pane's `pickLabel` button (or a double-click) hands it over. Rows have no ⋯ there.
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
		void nominationClocks.load();
		void libraryBackgrounds.load();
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

	const contents = new LibraryContents(() => data);
	const allItems = $derived(contents.items);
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

	const tagsOf = (row: Row) => tagNames(libraryLabels.for(row.key).tags);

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
				if (column === 'tags') return tagsOf(row).join(', ');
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

	const allColumns = $derived(libraryColumns({ kindName, folderOf, tagsOf }));
	// One kind only: no Kind column, as every row would say the same. A picker only picks.
	const columns = $derived(
		allColumns.filter((c) => !(onlyKind && c.id === 'kind') && !(onpick && c.id === 'more'))
	);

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
	/** The open item while it is there: deleted here or elsewhere, nothing is open. */
	const openItemKey = $derived(allItems.some((item) => item.key === openKey) ? openKey : undefined);
	const paneOpen = {
		get open() {
			return openItemKey !== undefined;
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

	/** The row marked in the list: the open item, or the folder just made. */
	let selectedKey = $state<string>();
	/** The Library page's window beside its sidebar fills the page (Page's `fill`). */
	const framed = $derived(sided.current && !onpick);
	export function fills() {
		return framed;
	}

	/**
	 * One tap or click opens (Trevor, 2026-12-23: picked option A over ticking, in place of the
	 * double click he asked for on 2026-10-18): a folder is entered, and an item shows beside the
	 * list with Preview on, else in a window, or goes to a picker.
	 */
	function tapRow(row: Row, event: MouseEvent) {
		// The second click of a double click lands on whatever the first one opened: not a tap.
		if (event.detail > 1 && (event as PointerEvent).pointerType === 'mouse') return;
		if (ticked && row.kind !== 'folder') toggleTicked(row.key);
		else activate(row);
	}

	/** A double click on an item beside its preview goes one further: its window, or the pick. */
	function doubleClickRow(row: Row) {
		if (ticked || row.kind === 'folder' || !previewing) return;
		if (onpick) pick(row.key);
		else openWindow(row.key);
	}

	function rowKey(row: Row, event: KeyboardEvent) {
		if (event.key === 'Enter') {
			event.preventDefault();
			activate(row);
		} else if (event.key === 'F2' && row.folderId) {
			event.preventDefault();
			folderActions?.rename(row.folderId);
		}
	}

	function activate(row: Row) {
		selectedKey = row.key;
		if (row.kind === 'folder') {
			currentFolder = row.folderId;
			term = '';
		} else if (previewing) {
			openKey = row.key;
		} else if (onpick) {
			pick(row.key);
		} else {
			openWindow(row.key);
		}
	}

	/** Hands the item to the picker's `onpick`. */
	function pick(key: string | undefined) {
		if (!onpick || !key) return;
		const script = contents.script(key);
		const saved = contents.character(key);
		const collection = contents.collection(key);
		if (script) onpick({ kind: 'script', script });
		else if (saved) onpick({ kind: 'character', saved });
		else if (collection) onpick({ kind: 'collection', collection });
	}

	// ---- A row's ⋯ (Trevor, 2026-12-23: "a ⋯ on every row") ----

	let folderActions = $state<FolderActions>();
	let rowActions = $state<RowActions>();
	/** The row whose ⋯ was opened last: what it opens (Publish, Delete, ...) stays with it. */
	let menuKey = $state<string>();
	let menuOpen = $state(false);
	/** That item's own actions, told by its pane (RowActions). */
	let menuActions = $state.raw<ItemActions>();
	function openMenu(row: Row) {
		if (menuKey !== row.key) menuActions = undefined;
		menuKey = row.key;
		menuOpen = true;
	}
	function menuOf(row: Row): MenuEntry[] | undefined {
		if (row.key !== menuKey) return undefined;
		const open = entry('open', () => activate(row));
		const id = row.folderId;
		if (id) {
			return [
				open,
				entry('rename', () => folderActions?.rename(id)),
				entry('move', () => folderActions?.move(id)),
				entry('delete', () => folderActions?.remove(id))
			];
		}
		const labels = entry('labels', () => rowActions?.editLabels());
		return rowEntries(open, menuActions ?? { more: [] }, labels);
	}

	// ---- Select several (Trevor, 2026-12-23, with option A) ----

	/** The ticked items' keys, from any folder; undefined while not selecting. */
	let ticked = $state.raw<readonly string[]>();
	const tickedItems = $derived(
		(ticked ?? []).filter((key) => allItems.some((item) => item.key === key))
	);
	export function selectSeveral() {
		place = 'files';
		ticked = [];
	}
	function toggleTicked(key: string) {
		ticked = ticked?.includes(key) ? ticked.filter((k) => k !== key) : [...(ticked ?? []), key];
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
		let newest: (typeof contents.scripts)[number] | undefined;
		for (const row of contents.scripts) {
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
	 * A new folder is made at once, named "New folder" (numbered when taken) and marked in the
	 * list; Rename under its ⋯, or F2, names it (Trevor, 2026-10-23: "just create, and name new folder").
	 */
	export function newFolder() {
		place = 'files';
		foldersOpen = false;
		const name = freeName(siblings(labels, 'folders', folder), t('library.newFolder'));
		const id = libraryLabels.add('folders', name, folder);
		if (id) selectedKey = `folder:${id}`;
	}
	/** A phone's Folders and tags sheet. */
	let foldersOpen = $state(false);
	/** What the phone's Folders button says: the open folder and the tags filtered by. */
	const narrowed = $derived([folderName(folder), ...tagNames(activeTags)].filter(Boolean));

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
		data-testid="library-manager"
		class:sided={sided.current}
		class:roomy={previewing}
		class:picking={!!onpick}
		class:framed
	>
		{#if sided.current}
			<div class="side">
				<div class="side-scroll" {@attach moreGlow} data-own-scroll>{@render sidebar()}</div>
			</div>
		{/if}

		<!-- One toolbar over the list (Trevor, 2026-10-18: the parts should feel connected). -->
		<div class="toolbar" class:ticking={!!ticked && !roomy.current}>
			{#if sided.current}
				{#if ticked}{@render selected()}{:else}<FolderBar bind:current={currentFolder} />{/if}
			{/if}
			<SearchField
				bind:value={term}
				shortcut={!onpick}
				label={t('library.search')}
				placeholder={t('library.searchPlaceholder')}
			/>
			{#if !sided.current}
				<!-- A phone's folders and tags open in a sheet, so the list starts near the top. -->
				{#if ticked}
					<div class="pinned">{@render selected()}</div>
				{:else}
					<div class="narrow" class:alone={!!onlyKind}>
						{#if !onlyKind}<KindSelect bind:kind={chosenKind} bind:place />{/if}
						<Button
							variant="field"
							icon="folder"
							aria-haspopup="dialog"
							aria-label={[t('library.navigation'), ...narrowed].join(', ')}
							onclick={() => (foldersOpen = true)}
							>{narrowed.join(' · ') || t('library.folders')}</Button
						>
					</div>
				{/if}
				{#if folder}<FolderBar bind:current={currentFolder} />{/if}
			{/if}
		</div>

		<div class="files" {@attach moreGlow} data-own-scroll={framed ? '' : undefined}>
			{#if place === 'campaigns'}
				<CampaignScripts {data} {term} framed={sided.current} />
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
						none={term.trim()
							? { icon: 'search', text: t('none.matches') }
							: { icon: 'library', text: t('none.items') }}
						framed={sided.current}
						fill={framed}
					/>
				</div>
			{/if}
		</div>

		{#if previewing}
			<div class="pane">
				<OpenedItem
					bind:open={() => isOpen(true), (v) => setOpen(true, v)}
					itemKey={openItemKey}
					{contents}
					{data}
					inline
					onchanged={openItem}
				/>
			</div>
		{/if}
	</div>
</ErrorBoundary>

<!-- The open item in a window: always without Preview, and from the preview when opened. -->
{#if !onpick && (!previewing || windowOpen)}
	<OpenedItem
		bind:open={() => isOpen(false), (v) => setOpen(false, v)}
		itemKey={openItemKey}
		{contents}
		{data}
		inline={false}
		onchanged={openItem}
	/>
{/if}

{#if !sided.current}
	<BottomSheet bind:open={foldersOpen} title={t('library.navigation')}
		>{@render sidebar()}</BottomSheet
	>
{/if}

{#snippet sidebar()}
	<LibrarySidebar
		bind:current={
			() => currentFolder,
			(id) => {
				currentFolder = id;
				foldersOpen = false;
			}
		}
		bind:kind={chosenKind}
		kinds={!onlyKind && sided.current}
		bind:place
		bind:tags={tagFilter}
		count={(f) => folderSize(items, labels, f)}
		onnewfolder={newFolder}
		onmove={move}
		onrename={(id) => folderActions?.rename(id)}
	/>
{/snippet}

{#snippet selected()}
	<SelectedBar keys={tickedItems} {contents} onclose={() => (ticked = undefined)} />
{/snippet}

{#snippet cell(row: Row, column: DataColumn<ColumnId, Row>)}
	{#if column.id === 'more'}
		<RowMenu
			name={row.name || t('common.none')}
			items={menuOf(row)}
			hidden={!!ticked}
			open={menuOpen}
			onopen={() => openMenu(row)}
			onclose={() => (menuOpen = false)}
		/>
	{:else}<LibraryCell
			{row}
			column={column.id}
			{browsing}
			where={folderOf(row)}
			kindName={kindName(row.kind)}
			ticked={ticked && row.kind !== 'folder' ? ticked.includes(row.key) : undefined}
			tags={tagsOf(row)}
			onTap={(e) => tapRow(row, e)}
			onDoubleClick={() => doubleClickRow(row)}
			onKey={(e) => rowKey(row, e)}
			onMove={move}
		/>{/if}
{/snippet}

<!-- The new folder isn't opened (Trevor, 2026-10-18); it is listed in the folder made in. -->
<FolderActions bind:this={folderActions} />

{#if menuKey && !menuKey.startsWith('folder:')}
	{#key menuKey}
		<RowActions
			bind:this={rowActions}
			itemKey={menuKey}
			{contents}
			{data}
			onactions={(actions) => (menuActions = actions)}
			onchanged={openItem}
		/>
	{/key}
{/if}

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
	/* Kinds and Folders share a row under the search. */
	.narrow {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, max-content);
		gap: var(--space-2);
	}
	.narrow.alone {
		grid-template-columns: minmax(0, 1fr);
	}
	/* Stays in reach while a long list is ticked. */
	.pinned {
		position: sticky;
		top: var(--app-top);
		z-index: var(--z-pinned-bar);
		border-radius: var(--card-radius);
		background: var(--card-background);
	}
	/* A phone's page has no margin (Page's `full`): the rows' lines reach the edges, their words
	   and the controls keep the page's. */
	.manager:not(.picking, .sided) .toolbar {
		padding: var(--space-3) var(--page-gutter) 0;
	}
	.manager:not(.picking, .sided) .files {
		--table-edge: var(--page-gutter);
	}
	/*
	 * Wider: one window, like a file manager (Trevor, 2026-10-18: the sidebar, list and pane
	 * felt like separate parts). Columns split by lines, one toolbar across the list and pane,
	 * and the open item marked in the accent in the list and on the pane. The page is its frame
	 * (Trevor, 2026-12-23); in a picker's dialog it has one of its own.
	 */
	.manager.sided {
		grid-template-columns: calc(16 * var(--u)) minmax(0, 1fr);
		grid-template-rows: auto 1fr;
		gap: 0;
		background: var(--card-background);
		--pin-background: var(--card-background);
		overflow: clip;
	}
	.manager.sided.picking {
		border: var(--card-border);
		border-radius: var(--card-radius);
	}
	/* The whole row answers, its ⋯ too. */
	@media (hover: hover) {
		.files :global(tbody tr:has([data-row-key]):hover) {
			background: var(--surface-selected);
		}
	}
	.sided .files :global(tr.selected) {
		box-shadow: inset 0.25rem 0 0 var(--accent);
	}
	.manager.sided.roomy {
		grid-template-columns: calc(16 * var(--u)) minmax(0, 1fr) minmax(0, 1fr);
	}
	.sided .side {
		grid-row: 1 / -1;
	}
	.sided .side-scroll {
		padding: var(--space-3);
	}
	/* The sidebar's dividing line runs the window's full height on the list's side. */
	.sided .toolbar {
		grid-column: 2 / -1;
		grid-template-columns: minmax(0, 1fr) minmax(0, min(20rem, 60%));
		align-items: center;
		padding: var(--space-2) var(--space-3);
		border-bottom: var(--card-border);
		border-inline-start: var(--card-border);
	}
	/* No room for both beside the sidebar: the ticked items' bar takes the search's place. */
	.sided .toolbar.ticking {
		grid-template-columns: minmax(0, 1fr);
	}
	.sided .toolbar.ticking > :global(*) {
		grid-area: 1 / 1;
	}
	/* Keeps the bar's height, so the list doesn't move. */
	.sided .toolbar.ticking :global(.search-field) {
		visibility: hidden;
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
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: minmax(0, 1fr);
	}
	/* Inside the column that stays in view, so its glowing lines stay with it. */
	.side-scroll {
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
