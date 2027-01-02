<script lang="ts">
	import { goto } from '$app/navigation';
	import { DIE_SIDES, NEW_CLOCK, type DieSides } from '#lib/core/open-table/live-parts.ts';
	import {
		SIZE_IDS,
		sizeFor,
		sizeIdOf,
		sizesFor,
		type SizeId
	} from '#lib/core/open-table/piece-sizes.ts';
	import {
		canHold,
		hasBack,
		MAX_DEAL,
		MAX_NAME_WORDS,
		turnsRound,
		type PieceFace as Face
	} from '#lib/core/open-table/pieces.ts';
	import {
		kindsIn,
		withBack,
		withCopy,
		withNewKind,
		withoutPiece,
		type DraftPiece
	} from '#lib/core/open-table/table-draft.ts';
	import { formatClock } from '#lib/core/rules/day/day-timer.ts';
	import { COUNTS, FIRST_LENGTH, LENGTHS } from '#lib/features/open-table/live-choices.ts';
	import PieceColour from '#lib/features/open-table/PieceColour.svelte';
	import PieceFace from '#lib/features/open-table/PieceFace.svelte';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { makerTable, newRef } from './draft.svelte.ts';
	import FaceFields from './FaceFields.svelte';
	import Held from './Held.svelte';
	import { heldPage } from './held-address.ts';
	import { heldOf, nameOf } from './piece-names.ts';

	/** One piece of a table being made: what is on it, and how it lies at the start of a game. */
	let { piece }: { piece: DraftPiece } = $props();

	const { shape, key } = $derived(piece);
	const held = $derived(heldOf(piece));
	const name = $derived(nameOf(piece));
	const at = $derived(makerTable.now.pieces.indexOf(piece));
	const front = $derived(piece.pile[0].front);
	const back = $derived(piece.pile[0].back);
	const change = (next: Partial<DraftPiece>, field?: string) =>
		makerTable.changePiece(key, next, field);

	const ratio = $derived(makerTable.ratioOf(piece));
	const sizes = $derived(sizesFor(shape, makerTable.now.size, ratio));
	const sizeId = $derived(sizeIdOf(piece, makerTable.now.size, ratio));
	const sizeName = (id: SizeId) =>
		t(shape === 'card' && id === 'medium' ? 'table-maker.size.playing' : `table-maker.size.${id}`);

	const length = $derived(
		piece.clock?.mode === 'down' ? Math.round(piece.clock.durationMs / 1000) : FIRST_LENGTH
	);
	const countdown = (seconds: number) =>
		({ mode: 'down', durationMs: seconds * 1000, elapsedMs: 0 }) as const;

	const setFront = (face: Face, field: string) =>
		change({ pile: [{ ...piece.pile[0], front: face }] }, `front ${field}`);
	const setBack = (face: Face, field: string) =>
		change({ pile: withBack(piece.pile, face) }, `back ${field}`);

	function copy() {
		const { table, key } = withCopy(makerTable.now, piece);
		makerTable.change(table);
		makerTable.chosen = key;
	}
	function addHeld() {
		makerTable.changePiece(key, (piece) => withNewKind(piece, newRef()));
		const { piece } = makerTable;

		if (piece) void goto(heldPage(at, kindsIn(piece).length - 1));
	}
</script>

<div class="settings" data-testid="table-maker-piece">
	<header>
		<h2>{name}</h2>
		{#if held !== undefined}<CountBadge count={held} />{/if}
		<span class="end">
			<IconButton
				icon="rotateClockwise"
				label={t('open-table.rotate')}
				disabled={!turnsRound(shape)}
				onclick={() => change({ turn: (piece.turn + 1) % 4 })}
			/>
			<IconButton icon="copy" label={t('table-maker.copy')} onclick={copy} />
			<DeleteButton
				label={t('table-maker.delete', { name })}
				onclick={() => {
					makerTable.change(withoutPiece(makerTable.now, key));
					makerTable.chosen = 'details';
				}}
			/>
		</span>
	</header>

	{#if held !== undefined}<Held {piece} {at} onAdd={addHeld} />{/if}

	{#if canHold(shape)}
		<TextField
			label={t('table-maker.name')}
			value={piece.name ?? ''}
			maxlength={MAX_NAME_WORDS}
			oninput={(words) => change({ name: words || undefined }, 'name')}
			testid="table-maker-piece-name"
		/>
	{:else if shape === 'tray'}
		<PieceColour
			value={front.colour}
			onChange={(colour) => colour && setFront({ ...front, colour }, 'colour')}
		/>
	{:else}
		<FaceFields face={front} onChange={setFront} testid="table-maker-piece-name" />
	{/if}
	<Select
		label={t('table-maker.size')}
		value={sizeId ?? 'own'}
		options={[
			...SIZE_IDS.filter((id) => sizes[id]).map((id) => ({ value: id, label: sizeName(id) })),
			// As an opened file had it.
			...(sizeId ? [] : [{ value: 'own' as const, label: t('table-maker.size.own') }])
		]}
		onChange={(id) =>
			id !== 'own' && change({ size: sizeFor(shape, makerTable.now.size, id, ratio) })}
		testid="table-maker-size"
	/>

	{#if shape === 'card'}
		<section class="back">
			<h3>{t('table-maker.back')}</h3>
			<span class="pic" style:aspect-ratio={makerTable.wideness(piece)}
				><PieceFace piece={{ shape, face: back }} /></span
			>
			<div class="fields">
				<FaceFields face={back} onChange={setBack} clearable testid="table-maker-back" />
			</div>
		</section>
	{:else if piece.die}
		{@const { die } = piece}
		<NumberSelect
			label={t('open-table.sides')}
			value={die.sides}
			max={20}
			values={DIE_SIDES}
			format={(n) => (n === 2 ? t('open-table.coin') : String(n))}
			onchange={(sides) => change({ die: { sides: sides as DieSides, up: sides - 1 } })}
			testid="table-maker-sides"
		/>
	{:else if piece.counter !== undefined}
		<NumberSelect
			label={t('table-maker.startsAt')}
			value={piece.counter}
			min={Math.min(0, piece.counter)}
			max={Math.max(piece.counter, ...COUNTS)}
			values={COUNTS}
			format={(n) => intl.number(n)}
			onchange={(counter) => change({ counter })}
			testid="table-maker-counter"
		/>
	{:else if piece.clock}
		{@const { clock } = piece}
		<Select
			label={t('open-table.clockShows')}
			value={clock.mode}
			options={(['time', 'up', 'down'] as const).map((value) => ({
				value,
				label: t(`open-table.clock.${value}`)
			}))}
			onChange={(mode) =>
				change({ clock: mode === 'down' ? countdown(length) : { ...NEW_CLOCK, mode } })}
		/>
		<NumberSelect
			label={t('open-table.clockLength')}
			value={length}
			max={Math.max(length, ...LENGTHS)}
			values={LENGTHS}
			format={(seconds) => formatClock(seconds * 1000)}
			onchange={(seconds) => change({ clock: countdown(seconds) })}
			disabled={clock.mode !== 'down'}
		/>
	{/if}

	<section>
		<h3>{t('table-maker.atStart')}</h3>
		{#if hasBack(shape)}
			<Toggle
				label={t('open-table.faceDown')}
				checked={!!piece.down}
				onChange={(on) => change({ down: on || undefined })}
			/>
		{/if}
		{#if canHold(shape)}
			<Toggle
				label={t('table-maker.shuffled')}
				checked={!!piece.shuffled}
				onChange={(on) => change({ shuffled: on || undefined })}
			/>
		{/if}
		{#if canHold(shape) || shape === 'bag'}
			<NumberSelect
				label={t('table-maker.deal')}
				value={piece.deal ?? 0}
				min={0}
				max={MAX_DEAL}
				format={(n) => (n ? String(n) : t('common.none'))}
				onchange={(deal) => change({ deal: deal || undefined })}
				testid="table-maker-deal"
			/>
		{/if}
		{#if shape === 'token'}
			<Toggle
				label={t('table-maker.corners')}
				checked={!!piece.square}
				onChange={(on) => change({ square: on || undefined })}
			/>
		{:else if shape === 'bag'}
			<Toggle
				label={t('table-maker.endless')}
				checked={!!piece.endless}
				onChange={(on) => change({ endless: on || undefined })}
			/>
		{/if}
		<Toggle
			label={t('open-table.locked')}
			checked={!!piece.locked}
			onChange={(on) => change({ locked: on || undefined })}
		/>
	</section>
</div>

<style>
	.settings {
		display: grid;
		gap: var(--space-4);
		padding: var(--space-3) var(--space-4) var(--space-4);
	}
	h2,
	h3 {
		margin: 0;
	}
	h2 {
		font-size: var(--section-title-size);
		overflow-wrap: anywhere;
	}
	h3 {
		font-size: 1rem;
	}
	header {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
	}
	.end {
		display: flex;
		margin-inline-start: auto;
	}
	section {
		display: grid;
		gap: var(--space-2);
	}
	.back {
		grid-template-columns: 6.2rem minmax(0, 1fr);
		column-gap: var(--space-4);
		align-items: start;
	}
	.back h3 {
		grid-column: 1 / -1;
	}
	.pic {
		--piece-width: 6.2rem;
	}
	.fields {
		display: grid;
		gap: var(--space-3);
		min-width: 0;
	}
</style>
