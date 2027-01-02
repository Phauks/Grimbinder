<script lang="ts">
	import type { TableAct } from '#lib/core/open-table/acts.ts';
	import { pileWith, drawPileOf } from '#lib/core/open-table/piles.ts';
	import type { ShownPiece } from '#lib/core/open-table/pieces.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BackButton from '#lib/ui/primitives/BackButton.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import LookThrough from './LookThrough.svelte';
	import PieceActions from './PieceActions.svelte';
	import PileSettings from './PileSettings.svelte';
	import { pieceName, pileName } from './piece-words.ts';
	import type { TableLink } from './table-link.svelte.ts';

	/**
	 * The chosen piece, in the pane beside a wide table or in a phone's sheet (`sheet`, whose own
	 * title and Back these are then): what can be done with it, a look through it, or its settings.
	 */
	interface Props {
		piece: ShownPiece;
		table: TableLink;
		me: string | undefined;
		people: readonly { id: string; name?: string }[];
		sheet?: boolean;
		/** Its settings are open. */
		settings: boolean;
		disabled: boolean;
		onact: (act: TableAct) => void;
		/** Opens a card up close: the piece itself, or one seen inside it. */
		onread: (id: string, from: 'table' | 'inside') => void;
		/** Looks through this pile in place of the one that is open. */
		onturn: (id: string) => void;
	}
	let {
		piece,
		table,
		me,
		people,
		sheet = false,
		settings = $bindable(),
		disabled,
		onact,
		onread,
		onturn
	}: Props = $props();

	const pieces = $derived([...(table.pieces?.values() ?? [])]);
	const looking = $derived(table.looking?.id === piece.id ? table.looking : undefined);
	/** A phone's sheet hides the table, so the piles that go together are beside each other here. */
	const piles = $derived.by(() => {
		if (!sheet || !piece.use) return [];
		const deck = piece.use.as === 'draw' ? piece : drawPileOf(piece, pieces);
		if (!deck) return [];
		return [deck, pileWith('discard', deck, pieces), pileWith('removed', deck, pieces)].flatMap(
			(pile) => (pile?.use ? [{ ...pile, as: pile.use.as }] : [])
		);
	});

	function back() {
		settings = false;
		table.stopLooking();
	}
</script>

{#snippet head()}
	<div class="head">
		<BackButton label={t('common.back')} hideLabel onclick={back} />
		<h2>{pileName(piece) ?? pieceName(piece)}</h2>
		{#if piece.count}<CountBadge count={piece.count} />{/if}
	</div>
{/snippet}

{#if settings}
	<div class="panel">
		{#if !sheet}{@render head()}{/if}
		<PileSettings
			use={piece.use}
			{people}
			{disabled}
			onchange={(use) => onact({ do: 'use', id: piece.id, ...(use ? { use } : {}) })}
		/>
	</div>
{:else if looking}
	<div class="panel" class:sheet data-fills>
		{#if !sheet}{@render head()}
		{:else if piles.length > 1}<Tabs
				label={t('open-table.piles')}
				bind:value={() => piece.id, (id) => id && onturn(id)}
				tabs={piles.map(({ id, as, count }) => ({
					value: id,
					label: t(`open-table.place.${as}`),
					count
				}))}
			/>{/if}
		<LookThrough
			{piece}
			{looking}
			{pieces}
			{me}
			{disabled}
			onlook={(asked) => table.look(piece.id, asked)}
			onpick={(at, to) => table.pick(at, to)}
			onread={(id) => onread(id, 'inside')}
		/>
	</div>
{:else}<PieceActions
		{piece}
		{pieces}
		{me}
		titled={sheet}
		{disabled}
		{onact}
		onread={() => onread(piece.id, 'table')}
		onlook={() => table.look(piece.id)}
		onsettings={() => (settings = true)}
	/>{/if}

<style>
	.panel {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-height: 0;
	}
	.panel[data-fills] {
		height: 100%;
	}
	.panel.sheet {
		/* What a sheet as tall as it gets leaves under its title. */
		height: calc(90dvh - 9.5rem);
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	h2 {
		margin: 0;
		font-size: var(--section-title-size);
	}
</style>
