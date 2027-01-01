<script lang="ts">
	import type { SeatId } from '#lib/core/model/index.ts';
	import { alignmentOf, trueCharacter } from '#lib/core/model/index.ts';
	import { canMoveTown, type PlannedPlace } from '#lib/core/modes/index.ts';
	import CharacterToken from '#lib/features/characters/CharacterToken.svelte';
	import Sentence from '#lib/features/characters/Sentence.svelte';
	import { slot } from '#lib/features/characters/slots.ts';
	import { seatName } from '#lib/features/game/seat-label.ts';
	import type { OpenGame } from '#lib/features/game/session.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PlaceSpot from '#lib/ui/seating/PlaceSpot.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import SeatDisc from '#lib/ui/seating/SeatDisc.svelte';
	import { DEFAULT_SEAT_LAYOUT, seatPoints } from '#lib/ui/seating/seat-layout.ts';

	/**
	 * One town's table while players are moved (MovePlayersDialog): who is there, who leaves
	 * (faded) and who arrives (ringed). With `seating`, each place between two seats can be pressed.
	 * Fills the positioned box it is put in.
	 */
	interface Props {
		towns: readonly OpenGame[];
		places: readonly PlannedPlace[];
		/** The player in hand, who goes to another town. */
		held?: PlannedPlace;
		/** Asks where the player in hand sits at this table. */
		seating: boolean;
		onperson: (place: PlannedPlace) => void;
		onplace: (after: SeatId) => void;
	}
	let { towns, places, held, seating, onperson, onplace }: Props = $props();

	/** A seat's token and its name take this much beside the next one, in px. */
	const BESIDE = 62;
	const SMALLEST = 44;
	const LARGEST = 92;

	let width = $state(0);
	let height = $state(0);
	const points = $derived(
		seatPoints(
			places.flatMap((p) => [p.seatId, `${p.seatId}-after`]),
			DEFAULT_SEAT_LAYOUT,
			{ width: width || 1, height: height || 1 }
		)
	);
	const size = $derived.by(() => {
		const each = (Math.PI * 0.41 * (width + height)) / Math.max(places.length, 1);
		const room = Math.min(LARGEST, each - BESIDE, Math.min(width, height) * 0.2);
		return Math.round(Math.max(SMALLEST, room));
	});
	const nameOf = (place: PlannedPlace) => seatName(towns[place.town].game, place.seatId);
</script>

<div class="ring" bind:clientWidth={width} bind:clientHeight={height}>
	{#each places as place, i (place.seatId)}
		{@const { game, characters } = towns[place.town]}
		{@const seat = game.seats[place.seatId]}
		{@const name = nameOf(place)}
		{@const id = trueCharacter(game, place.seatId, characters)}
		{@const character = id && characters.get(id)}
		{#snippet face()}{#if character}<CharacterToken
					{character}
					alignment={alignmentOf(game, place.seatId)}
					{size}
				/>{/if}{/snippet}
		<button
			type="button"
			class="seat"
			data-moving={place.moving}
			aria-pressed={held?.seatId === place.seatId || !!place.moving}
			disabled={!seat || !canMoveTown(seat) || (seating && !place.moving)}
			style:left="{points[i * 2]?.x}%"
			style:top="{points[i * 2]?.y}%"
			style:--disc="{size}px"
			onclick={() => onperson(place)}
		>
			<span class="disc"
				><SeatDisc
					{size}
					{name}
					number={i + 1}
					dead={seat?.dead}
					face={character ? face : undefined}
					nameBelow
				/></span
			>
			<span class="name"><PlayerBadge {name} /></span>
		</button>
		{#if seating}
			<PlaceSpot
				small
				at={points[i * 2 + 1] ?? { x: 50, y: 50 }}
				between={[nameOf(place), nameOf(places[(i + 1) % places.length])]}
				onclick={() => onplace(place.seatId)}
			/>
		{/if}
	{/each}
	{#if seating && held}
		<p>
			<Sentence text={t('modes.towns.whereSits', { player: slot('player') })}
				>{#snippet fill()}<PlayerBadge name={nameOf(held)} />{/snippet}</Sentence
			>
		</p>
	{/if}
</div>

<style>
	.ring {
		position: absolute;
		inset: 0;
	}
	/* Placed by its token's middle, as on every ring of seats. */
	.seat {
		position: absolute;
		display: grid;
		justify-items: center;
		min-inline-size: var(--tap-target);
		padding: 0;
		translate: -50% calc(var(--disc) / -2);
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	.seat:disabled {
		cursor: default;
	}
	.disc {
		position: relative;
		display: grid;
		justify-items: center;
	}
	.name {
		z-index: var(--z-above);
		margin-block-start: -0.6rem; /* overlap-ok: the name sits on the token's rim, as on the grim */
		font-size: 0.95rem;
	}
	.seat:has(:global([data-dead])) {
		opacity: 0.45;
	}
	.seat[data-moving='leaving'] {
		opacity: 0.6;
	}
	.seat[data-moving='leaving'] .disc > :global(*) {
		opacity: 0.4;
	}
	.seat[data-moving='leaving']::before {
		content: '';
		position: absolute;
		inset-block-start: 0;
		inline-size: var(--disc);
		block-size: var(--disc);
		border: 0.15rem dashed var(--on-surface-muted);
		border-radius: 50%;
	}
	.seat:is([data-moving='arriving'], [aria-pressed='true']:not([data-moving])) .disc::after {
		content: '';
		position: absolute;
		inset-block-start: -0.4rem;
		inset-inline-start: 50%;
		inline-size: calc(var(--disc) + 0.8rem);
		block-size: calc(var(--disc) + 0.8rem);
		translate: -50% 0;
		border: 0.22rem solid var(--accent);
		border-radius: 50%;
	}
	p {
		position: absolute;
		inset: 50% auto auto 50%;
		max-inline-size: 62%;
		margin: 0;
		translate: -50% -50%;
		font-size: 1.1rem;
		text-align: center;
	}
</style>
