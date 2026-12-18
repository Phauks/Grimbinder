<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { MAX_PLACES, PIECE_KINDS, type PieceKind } from '#lib/ui/seating/room-map.ts';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import type { PieceArranging } from '#lib/features/board/piece-arranging.svelte.ts';

	/**
	 * Seating's room map tools (plan M105): a button to add each kind of furniture, and the
	 * picked piece's Turn, Remove, Name and Places. Always drawn whole, its fields off while
	 * nothing is picked, so picking a piece moves nothing (no reflow). In the pane's Seats
	 * beside the board, or the Room map sheet from Seating's bar on a phone.
	 */
	interface Props {
		pieces: PieceArranging;
		/** After a piece is added (a phone's sheet closes, so the piece is in view). */
		onAdded?: () => void;
	}

	let { pieces, onAdded }: Props = $props();
	const piece = $derived(pieces.piece);
	const ICONS: Record<PieceKind, IconSlot> = {
		couch: 'couch',
		armchair: 'armchair',
		chair: 'chair',
		cushion: 'cushion',
		table: 'furnitureTable'
	};
</script>

<div class="room-map-tools" data-testid="room-map-tools">
	<div class="add" role="group" aria-label={t('room.map.title')}>
		{#each PIECE_KINDS as kind (kind)}
			<IconButton
				icon={ICONS[kind]}
				label={t(`room.map.add.${kind}`)}
				onclick={() => {
					pieces.add(kind);
					onAdded?.();
				}}
			/>
		{/each}
	</div>
	<div class="picked" data-testid="room-map-picked">
		<div class="head">
			{#if piece}
				<span class="title">{t(`room.map.${piece.kind}`)}</span>
			{:else}
				<span class="title"><NoneState inline /></span>
			{/if}
			<IconButton
				icon="rotateClockwise"
				label={t('room.map.turn')}
				disabled={!piece}
				onclick={() => pieces.turn()}
			/>
			<DeleteButton
				label={t('room.map.remove')}
				disabled={!piece}
				onclick={() => pieces.remove()}
			/>
		</div>
		<TextField
			label={t('room.map.name')}
			value={piece?.name ?? ''}
			maxlength={40}
			disabled={!piece}
			oninput={(name) => pieces.rename(name)}
		/>
		<NumberSelect
			label={t('room.map.places')}
			value={piece?.places ?? 1}
			min={piece?.kind === 'couch' ? 2 : 0}
			max={MAX_PLACES}
			disabled={piece?.kind !== 'couch'}
			onchange={(n) => pieces.setPlaces(n)}
		/>
	</div>
</div>

<style>
	.room-map-tools {
		display: grid;
		gap: var(--space-2);
	}
	.add {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}
	.picked {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-2);
		border: var(--control-border);
		border-radius: var(--radius-md);
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--space-1);
	}
	.title {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		font-family: var(--font-control);
		color: var(--heading);
		white-space: nowrap;
		text-overflow: ellipsis;
	}
</style>
