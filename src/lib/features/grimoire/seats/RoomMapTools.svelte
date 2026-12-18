<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import {
		ANGLE_STEP,
		BLOCKER_SHAPES,
		MAX_SEAT,
		type BlockerShape
	} from '#lib/ui/seating/room-map.ts';
	import type { MapArranging } from '#lib/features/board/map-arranging.svelte.ts';

	/**
	 * Seating's room map tools (plan M105): add a seat spot or a blocker, or draw a blocker
	 * corner by corner, and the picked one's Name, Seat (a spot), Shape and Angle (a blocker).
	 * Always drawn whole, the fields that don't fit what is picked turned off, so picking
	 * moves nothing (no reflow). In the pane's Seats beside the board, on the Room map page, or
	 * the Room map sheet from Seating's bar on a phone.
	 */
	interface Props {
		room: MapArranging;
		/** After something is added or Draw starts (a phone's sheet closes, so the board shows). */
		onAdded?: () => void;
	}

	let { room, onAdded }: Props = $props();
	const spot = $derived(room.spot);
	const blocker = $derived(room.blocker);
	const drawing = $derived(room.drawing);
	const shapes = BLOCKER_SHAPES.map((value) => ({ value, label: t(`room.map.shape.${value}`) }));
	const angles = Array.from({ length: 360 / ANGLE_STEP }, (_, i) => i * ANGLE_STEP);
	const title = $derived(
		drawing
			? t('room.map.newBlocker')
			: spot
				? t('room.map.seat', { n: spot.seat })
				: (blocker?.name ?? (blocker ? t('room.map.blocker') : undefined))
	);

	function added() {
		onAdded?.();
	}
</script>

<div class="room-map-tools" data-testid="room-map-tools">
	<div class="add" role="group" aria-label={t('room.map.title')}>
		<Button
			variant="quiet"
			icon="seatSpot"
			aria-label={t('room.map.add.spot')}
			onclick={() => {
				room.addSpot();
				added();
			}}>{t('room.map.spot')}</Button
		>
		<Button
			variant="quiet"
			icon="blocker"
			aria-label={t('room.map.add.blocker')}
			onclick={() => {
				room.addBlocker();
				added();
			}}>{t('room.map.blocker')}</Button
		>
		{#if drawing}
			<Button
				variant="accent"
				icon="check"
				disabled={drawing.length < 3}
				onclick={() => room.finishDrawing()}>{t('room.map.done')}</Button
			>
		{:else}
			<Button
				variant="quiet"
				icon="drawOutline"
				aria-label={t('room.map.add.draw')}
				onclick={() => {
					room.startDrawing();
					added();
				}}>{t('room.map.draw')}</Button
			>
		{/if}
	</div>
	<div class="picked" data-testid="room-map-picked">
		<div class="head">
			<span class="title">
				{#if title}{title}{:else}<NoneState inline />{/if}
			</span>
			<IconButton
				icon="undo"
				label={t('room.map.undoCorner')}
				disabled={!drawing?.length}
				onclick={() => room.undoCorner()}
			/>
			<DeleteButton
				label={drawing ? t('room.map.stopDrawing') : t('room.map.remove')}
				disabled={!drawing && !spot && !blocker}
				onclick={() => (drawing ? room.stopDrawing() : room.remove())}
			/>
		</div>
		<TextField
			label={t('room.map.name')}
			value={spot?.name ?? blocker?.name ?? ''}
			maxlength={40}
			disabled={!spot && !blocker}
			oninput={(name) => room.rename(name)}
		/>
		<NumberSelect
			label={t('room.map.spotSeat')}
			value={spot?.seat ?? 1}
			min={1}
			max={MAX_SEAT}
			format={(n) => t('room.map.seat', { n })}
			disabled={!spot}
			onchange={(n) => room.setSeat(n)}
		/>
		<ChoiceGroup
			label={t('room.map.shape')}
			layout="joined"
			value={blocker?.shape ?? 'box'}
			options={shapes}
			disabled={!blocker}
			onChange={(shape: BlockerShape) => room.setShape(shape)}
		/>
		<NumberSelect
			label={t('room.map.angle')}
			value={blocker?.turn ?? 0}
			min={0}
			max={360 - ANGLE_STEP}
			values={angles}
			format={(n) => `${n}°`}
			disabled={!blocker}
			onchange={(n) => room.setTurn(n)}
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
