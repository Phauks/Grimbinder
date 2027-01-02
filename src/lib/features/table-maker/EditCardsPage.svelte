<script lang="ts">
	import { onMount } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { MAX_PILE, type PieceFace as Face } from '#lib/core/open-table/pieces.ts';
	import {
		heldCount,
		kindsIn,
		withFronts,
		withKind,
		withNewKind,
		type PieceKind
	} from '#lib/core/open-table/table-draft.ts';
	import { keptPictures } from '#lib/features/open-table/kept-pictures.svelte.ts';
	import { setTablePictures } from '#lib/features/open-table/piece-look.ts';
	import PieceFace from '#lib/features/open-table/PieceFace.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Columns from '#lib/ui/layout/Columns.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import WaitingRows from '#lib/ui/layout/WaitingRows.svelte';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import AddRow from '#lib/ui/primitives/AddRow.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { loadDraft, makerTable, newRef, tableDraft } from './draft.svelte.ts';
	import { heldPage, readHeldAddress, SHEET } from './held-address.ts';
	import CutSheet from './CutSheet.svelte';
	import HeldFields from './HeldFields.svelte';
	import { frontsFrom } from './pick-pictures.ts';
	import PickPictures from './PickPictures.svelte';
	import { heldOf, nameOf } from './piece-names.ts';

	/**
	 * The cards of a deck on the Table maker, or what is in a bag (Trevor, 2027-01-01: "a modal
	 * feels wrong", then picked "Yes, build these pages"): a list with the chosen one beside it,
	 * which on a phone is a page of its own. The address says which deck and which card.
	 */
	const wide = new MediaQuery('min-width: 56rem', true);
	setTablePictures(keptPictures.urlOf);

	let loaded = $state(false);
	onMount(() => void loadDraft().then(() => (loaded = true)));
	$effect(() => {
		if (loaded) tableDraft.keep();
	});

	const address = $derived(readHeldAddress(page.url.hash));
	const at = $derived(address?.piece ?? 0);
	const piece = $derived(loaded ? makerTable.now.pieces[at] : undefined);
	const held = $derived(piece && heldOf(piece) !== undefined ? piece : undefined);
	const kinds = $derived(held ? kindsIn(held) : []);
	const cutting = $derived(address?.under === SHEET);
	const under = $derived(typeof address?.under === 'number' ? address.under : undefined);
	const chosen = $derived(
		cutting || (under === undefined && !wide.current)
			? undefined
			: kinds[Math.min(under ?? 0, kinds.length - 1)]
	);
	const room = $derived(MAX_PILE - (held ? heldCount(held) : 0));
	const nameOfKind = ({ sides, item }: PieceKind) =>
		sides.front.words || t(`open-table.shape.${item?.shape ?? held?.shape ?? 'card'}`);

	// Another table is on the designer now, or this address came from another device.
	$effect(() => {
		if (loaded && !held) void goto(resolve('/game-designer'), { replace: true });
	});

	/** On a phone a card is a page over the list; beside it, one takes another's place. */
	const open = (kind: number) =>
		void goto(heldPage(at, kind), { replace: wide.current, reset: !wide.current });

	function add() {
		if (!held) return;
		makerTable.changePiece(held.key, (one) => withNewKind(one, newRef()));
		open(kinds.length - 1);
	}
	/** One card for each, where there is room. */
	function addFronts(fronts: Face[]) {
		if (!held) return;
		if (fronts.length > room) toast(t('table-maker.full', { count: MAX_PILE }));
		makerTable.changePiece(held.key, (one) => withFronts(one, fronts, newRef));
	}
	async function addPictures(files: File[]) {
		const { fronts, failed } = await frontsFrom(files);
		if (failed) toast(t('table-maker.notPicture', { count: failed }));
		if (fronts.length) addFronts(fronts);
	}
	function remove({ id }: PieceKind) {
		if (!held) return;
		makerTable.changePiece(held.key, (one) => withKind(one, id, undefined));

		if (!wide.current) void goto(heldPage(at), { replace: true });
	}
	async function save() {
		try {
			toast(t('layers.saved', { name: (await tableDraft.saved()).name }));
		} catch {
			toast(t('table-maker.notSaved'));
		}
	}

	const up = $derived([
		{ label: t('modes.builder.heading'), href: resolve('/game-designer'), wayBack: true },
		...(held && (cutting || (chosen && !wide.current))
			? [{ label: nameOf(held), href: heldPage(at) }]
			: [])
	]);
</script>

<svelte:window onpagehide={() => void tableDraft.keepNow()} />

{#snippet one()}
	{#if held && chosen}
		{#key `${chosen.id} ${held.key}`}
			<HeldFields
				piece={held}
				kind={chosen}
				last={held.shape !== 'bag' && kinds.length === 1}
				onDelete={() => remove(chosen)}
			/>
		{/key}
	{/if}
{/snippet}

{#snippet list()}
	<div class="list" {@attach moreGlow}>
		<div class="ways">
			<PickPictures
				label={t('table-maker.addPictures')}
				multiple
				disabled={room <= 0}
				onPick={addPictures}
				testid="table-maker-pictures-file"
			/>
			<Button
				icon="asIcons"
				disabled={room <= 0}
				onclick={() => void goto(heldPage(at, SHEET))}
				data-testid="table-maker-cut-sheet">{t('table-maker.cutSheet')}</Button
			>
		</div>
		<ul data-testid="table-maker-list">
			{#each kinds as kind, index (kind.id)}
				{@const shape = kind.item?.shape ?? held!.shape}
				<li>
					<button
						type="button"
						aria-current={wide.current && kind === chosen ? 'true' : undefined}
						onclick={() => open(index)}
					>
						<span
							class="pic"
							style:aspect-ratio={makerTable.wideness({
								shape,
								size: kind.item ? kind.item.size : held!.size,
								pile: [kind.sides]
							})}
							><PieceFace piece={{ ...kind.item, shape, face: kind.sides.front, count: 1 }} /></span
						>
						<span class="name">{nameOfKind(kind)}</span>
						<CountBadge count={kind.copies} times />
					</button>
				</li>
			{:else}
				<NoneState as="li" icon="bag" text={t('open-table.bagEmpty')} />
			{/each}
		</ul>
		<AddRow
			label={t(held?.shape === 'card' ? 'table-maker.addCard' : 'table-maker.addToken')}
			disabled={!held || room <= 0}
			onclick={add}
			data-testid="table-maker-add-held"
		/>
	</div>
{/snippet}

<Page
	title={cutting
		? t('table-maker.cutSheet')
		: chosen && !wide.current
			? nameOfKind(chosen)
			: held
				? nameOf(held)
				: ''}
	crumbs={up}
	full
	fill
>
	{#snippet subtitle()}<CountBadge count={held ? heldCount(held) : 0} />{/snippet}
	{#snippet actions()}
		<IconButton
			icon="undo"
			label={t('common.undo')}
			disabled={!makerTable.canUndo}
			onclick={() => makerTable.undo()}
		/>
		<IconButton
			icon="redo"
			label={t('table-maker.redo')}
			disabled={!makerTable.canRedo}
			onclick={() => makerTable.redo()}
		/>
		<IconButton
			icon="save"
			label={t(tableDraft.isSaved ? 'common.saved' : 'common.save')}
			disabled={!tableDraft.ready || tableDraft.isSaved}
			onclick={() => void save()}
			data-testid="builder-save"
		/>
	{/snippet}
	{#if !held}
		<WaitingRows label={t('table-maker.opening')} rows={6} />
	{:else if cutting}
		<CutSheet
			{room}
			onCut={(fronts) => {
				addFronts(fronts);
				void goto(heldPage(at), { replace: true });
			}}
		/>
	{:else if wide.current}
		<Columns
			template="minmax(0, 1fr) 24rem"
			on
			joined
			end={one}
			endLabel={t(held.shape === 'card' ? 'open-table.shape.card' : 'open-table.piece')}
		>
			{@render list()}
		</Columns>
	{:else if chosen}
		{@render one()}
	{:else}
		{@render list()}
	{/if}
</Page>

<style>
	.list {
		display: grid;
		align-content: start;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-4);
	}
	.ways {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		border-bottom: var(--card-border);
	}
	li button {
		display: grid;
		grid-template-columns: 2.6rem minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
		width: 100%;
		min-height: var(--tap-target);
		padding: var(--space-2);
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	li button:hover {
		background: var(--surface-hover);
	}
	li button[aria-current] {
		background: var(--surface-selected);
	}
	.pic {
		--piece-width: 2.6rem;
	}
	.name {
		font-weight: 600;
		overflow-wrap: anywhere;
	}
</style>
