<script lang="ts">
	import { onMount } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { playingCards } from '#lib/core/open-table/playing-cards.ts';
	import { PIECE_SHAPES, type PieceShape } from '#lib/core/open-table/pieces.ts';
	import { draftProblems, inOrder, withNewPiece } from '#lib/core/open-table/table-draft.ts';
	import { packedTableText } from '#lib/core/open-table/kept-pictures.ts';
	import type { SavedTable } from '#lib/core/open-table/table-file.ts';
	import DesignerNav from '#lib/features/game-designer/DesignerNav.svelte';
	import { fileScripts, keepFileScripts } from '#lib/features/open-table/kept-scripts.ts';
	import { keptPictures } from '#lib/features/open-table/kept-pictures.svelte.ts';
	import { opening } from '#lib/features/open-table/opening.svelte.ts';
	import { setTablePictures } from '#lib/features/open-table/piece-look.ts';
	import { savedTables } from '#lib/features/open-table/saved-tables.svelte.ts';
	import { SurfaceView } from '#lib/features/open-table/surface-view.svelte.ts';
	import TableSurface from '#lib/features/open-table/TableSurface.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BuilderTools from '#lib/ui/builder/BuilderTools.svelte';
	import OpenSavedDialog from '#lib/ui/builder/OpenSavedDialog.svelte';
	import { downloadFile, fileNameFor } from '#lib/ui/download.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Columns from '#lib/ui/layout/Columns.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import WaitingRows from '#lib/ui/layout/WaitingRows.svelte';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Menu, { type MenuEntry } from '#lib/ui/primitives/Menu.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { loadDraft, makerTable, newRef, tableDraft } from './draft.svelte.ts';
	import { DETAILS } from './maker-table.svelte.ts';
	import { heldOf, nameOf, SHAPE_ICON } from './piece-names.ts';
	import PieceSettings from './PieceSettings.svelte';
	import TableDetails from './TableDetails.svelte';
	import ToDo from './ToDo.svelte';

	/**
	 * The Game designer with a table on it (plan M254; Trevor, 2027-01-01, picked "A: in the
	 * designer's three columns"): its pieces at the left, the chosen one's settings beside them,
	 * and the table itself at the right, where a piece is dragged to its place. What is made here
	 * is the same file an import writes, kept in the Library and opened in any room.
	 */
	const OUTPUT = 'output';
	const wide = new MediaQuery('min-width: 64rem', true);
	/** Dice are rolled in a room, not here. */
	const NO_DICE: ReadonlySet<string> = new Set();
	const view = new SurfaceView();
	setTablePictures(keptPictures.urlOf);
	$effect(() => {
		view.table = makerTable.now.size;
	});

	let loaded = $state(false);
	onMount(() => {
		void loadDraft().then(() => {
			loaded = true;
			openFromHash();
		});
	});
	$effect(() => {
		if (loaded) tableDraft.keep();
	});

	let side = $state<'table' | typeof OUTPUT>('table');
	/** On a phone the output takes the settings' place. */
	let output = $state(false);
	const pieces = $derived(inOrder(makerTable.now));
	const problems = $derived(draftProblems(tableDraft.name, makerTable.now.pieces));
	const outputLabel = $derived(
		problems.length
			? t('modes.builder.outputProblems', { count: problems.length })
			: t('modes.builder.output')
	);
	const groups = $derived([
		{
			id: DETAILS,
			sections: [
				{
					id: DETAILS,
					label: t('modes.builder.details'),
					icon: 'edit' as const,
					problems: tableDraft.name.trim() ? 0 : 1
				}
			]
		},
		{
			id: 'pieces',
			heading: t('table-maker.onTable'),
			sections: pieces.map((piece) => ({
				id: piece.key,
				label: nameOf(piece),
				icon: SHAPE_ICON[piece.shape],
				problems: problems.find(({ key }) => key === piece.key)?.count ?? 0,
				held: heldOf(piece)
			}))
		}
	]);

	function go(id: string) {
		output = id === OUTPUT;
		if (!output) makerTable.chosen = id;
	}

	function add(shape: PieceShape, cards?: ReturnType<typeof playingCards>) {
		const { table, key } = withNewPiece(makerTable.now, shape, newRef(), cards);
		makerTable.change(table);
		go(key);
	}
	const kinds = $derived<MenuEntry[]>([
		...PIECE_SHAPES.map((shape) => ({
			value: shape,
			label: t(shape === 'card' ? 'table-maker.pile.card' : `open-table.shape.${shape}`),
			icon: SHAPE_ICON[shape],
			onSelect: () => add(shape)
		})),
		{
			value: 'playing',
			label: t('table-maker.playingCards'),
			icon: 'deal',
			divider: true,
			onSelect: () => add('card', playingCards())
		}
	]);

	let openOpen = $state(false);
	let clearOpen = $state(false);
	let replaceOpen = $state(false);
	let replacing = $state.raw<SavedTable>();

	/** `/game-designer#table=<id>` opens one from the Library, `#table` what was here last. */
	function openFromHash() {
		const id = new URLSearchParams(location.hash.slice(1)).get('table');
		if (id === null) return;
		history.replaceState(history.state, '', location.pathname);
		const table = savedTables.get(id);
		if (table && id !== tableDraft.editing) choose(table);
	}
	function choose(table: SavedTable) {
		openOpen = false;
		if (tableDraft.untouched || tableDraft.isSaved) tableDraft.open(table);
		else {
			replacing = table;
			replaceOpen = true;
		}
	}

	async function save(asNew = false) {
		const from = tableDraft.editing;
		try {
			const table = await tableDraft.saved(asNew);
			// An opened table's own scripts go with a copy of it, on this device alone.
			const scripts = from && from !== table.id ? await fileScripts(from) : undefined;
			if (scripts) await keepFileScripts(table.id, scripts);
			toast(t('layers.saved', { name: table.name }));
			return table;
		} catch {
			// Storage full or blocked, or too much on the table: what was made stays here.
			toast(t('table-maker.notSaved'));
			return undefined;
		}
	}
	/** As it stands, saved or not: a room gets its own copy. */
	async function tryIt() {
		const table = tableDraft.isSaved ? await tableDraft.saved() : tableDraft.file();
		opening.send({ table });
		await goto(resolve('/open-table'));
	}
	async function download() {
		const table = await save();
		if (table)
			downloadFile(
				fileNameFor(table.name, table.id),
				packedTableText(table, await keptPictures.packed(table))
			);
	}
</script>

<svelte:window onhashchange={openFromHash} onpagehide={() => void tableDraft.keepNow()} />

{#snippet surface()}
	<div class="table">
		<TableSurface
			table={makerTable}
			{view}
			chosen={makerTable.piece?.key}
			picked={NO_DICE}
			lined={[]}
			onclose={() => {}}
			solid={false}
			onchoose={(key) => key !== undefined && go(key)}
			onbutton={() => {}}
			offline={false}
			coming={undefined}
			overHand={false}
		/>
	</div>
{/snippet}

{#snippet tools()}
	<IconButton
		icon="undo"
		label={t('common.undo')}
		disabled={!makerTable.canUndo}
		onclick={() => makerTable.undo()}
	/>
	<IconButton icon="fullScreen" label={t('open-table.fit')} onclick={() => view.fit()} />
{/snippet}

{#snippet adder(face: 'row' | 'icon')}
	<Menu
		label={t('open-table.add')}
		icon="add"
		items={kinds}
		trigger={face === 'row' ? addRow : undefined}
		triggerAttrs={{ 'data-testid': 'table-maker-add' }}
	/>
{/snippet}
{#snippet addRow()}<span class="add"><Icon name="add" /> {t('open-table.add')}</span>{/snippet}

{#snippet nav()}
	<div class="nav">
		<DesignerNav
			{groups}
			current={makerTable.chosen}
			onGo={go}
			problems={problems.length}
			onProblems={() => (side = OUTPUT)}
		/>
		{@render adder('row')}
	</div>
{/snippet}

{#snippet settings()}
	{#if makerTable.piece}{#key makerTable.chosen}<PieceSettings piece={makerTable.piece} />{/key}
	{:else}<TableDetails />{/if}
{/snippet}

{#snippet right()}
	<div class="right">
		<div class="bar">
			<div class="tabs">
				<Tabs
					dense
					bind:value={side}
					label={t('table-maker.theTable')}
					tabs={[
						{ value: 'table', label: t('table-maker.theTable') },
						{ value: OUTPUT, label: outputLabel }
					]}
				/>
			</div>
			{@render tools()}
		</div>
		{#if side === 'table'}{@render surface()}{:else}<ToDo onGo={go} />{/if}
	</div>
{/snippet}

<Page full fill>
	{#snippet actions()}
		<BuilderTools
			save={{
				ready: tableDraft.ready,
				saved: tableDraft.isSaved,
				editing: tableDraft.isEditing,
				onSave: () => void save(),
				onSaveNew: () => void save(true)
			}}
			own={{
				value: 'try',
				icon: 'quickPlay',
				label: t('table-maker.try'),
				disabled: !tableDraft.ready,
				onSelect: () => void tryIt()
			}}
			openLabel={t('table-maker.open')}
			openDisabled={savedTables.list.length === 0}
			onOpen={() => (openOpen = true)}
			downloadLabel={t('table-maker.download')}
			downloadDisabled={!tableDraft.ready}
			onDownload={() => void download()}
			clearLabel={t('table-maker.new')}
			clearDisabled={tableDraft.untouched}
			onClear={() => (tableDraft.isSaved ? tableDraft.clear() : (clearOpen = true))}
		/>
	{/snippet}

	<div class="maker" data-testid="table-maker">
		{#if !loaded}
			<WaitingRows label={t('table-maker.opening')} rows={6} />
		{:else if wide.current}
			<Columns
				template="12rem minmax(19rem, 23rem) minmax(0, 1fr)"
				on
				joined
				start={nav}
				startCard
				end={right}
				endCard
				endLabel={t('table-maker.theTable')}
			>
				{@render settings()}
			</Columns>
		{:else}
			<div class="stacked">
				{@render surface()}
				<div class="pick">
					<Select
						label={t('open-table.piece')}
						hideLabel
						value={output ? OUTPUT : makerTable.chosen}
						options={[
							...groups.flatMap(({ heading, sections }) =>
								sections.map(({ id, label }) => ({ value: id, label, group: heading }))
							),
							{ value: OUTPUT, label: outputLabel }
						]}
						onChange={go}
						testid="table-maker-pick"
					/>
					{@render adder('icon')}
					{@render tools()}
				</div>
				<div class="under" {@attach moreGlow}>
					{#if output}<ToDo onGo={go} />{:else}{@render settings()}{/if}
				</div>
			</div>
		{/if}
	</div>
</Page>

<OpenSavedDialog
	bind:open={openOpen}
	title={t('table-maker.openTitle')}
	items={savedTables.list}
	key={(table) => table.id}
	onChoose={choose}
	testid="table-maker-saved"
>
	{#snippet row(table)}{table.name}{/snippet}
</OpenSavedDialog>

<ConfirmDialog
	bind:open={replaceOpen}
	title={t('layers.replaceTitle', { name: replacing?.name ?? '' })}
	danger
	onConfirm={() => replacing && tableDraft.open(replacing)}
>
	<p>{t('layers.replaceBody')}</p>
</ConfirmDialog>
<ConfirmDialog
	bind:open={clearOpen}
	title={t('table-maker.clearTitle')}
	danger
	onConfirm={() => tableDraft.clear()}
>
	<p>{t('layers.replaceBody')}</p>
</ConfirmDialog>

<style>
	.maker {
		container: designer / inline-size;
		display: grid;
		min-height: 0;
		height: 100%;
	}
	.nav {
		display: flex;
		flex-direction: column;
		min-height: 0;
		max-height: 100%;
	}
	.nav > :global(nav) {
		min-height: 0;
	}
	.add {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		min-height: var(--tap-target);
		margin: 0 var(--space-2) var(--space-2);
		padding: 0 var(--space-3);
		border: 1px dashed var(--border); /* px-ok: hairline */
		border-radius: var(--radius-md);
		color: var(--on-surface-muted);
		font-weight: 600;
	}
	.right {
		display: flex;
		flex-direction: column;
		height: 100%;
		min-height: 0;
	}
	.bar {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
	}
	.tabs {
		flex: 1;
		min-width: 0;
		max-width: 20rem;
		margin-inline-end: auto;
	}
	.table {
		display: flex;
		flex: 1;
		min-width: 0;
		min-height: 0;
		padding: var(--space-3);
	}
	/* The table on top at every scroll; the settings under it scroll on their own. */
	.stacked {
		display: grid;
		grid-template-rows: 32dvh auto minmax(0, 1fr);
		min-height: 0;
	}
	.pick {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto auto auto;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-4);
		border-block: var(--card-border);
	}
	.under {
		min-height: 0;
		overflow-y: auto;
	}
</style>
