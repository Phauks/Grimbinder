<script lang="ts">
	import { alignmentOf, trueCharacter, type SeatId } from '#lib/core/model/index.ts';
	import {
		besideAfter,
		leavingTown,
		movesOnDay,
		plannedPlaces,
		withoutMove,
		type GameMode,
		type PlannedMove,
		type PlannedPlace
	} from '#lib/core/modes/index.ts';
	import { dayNumber } from '#lib/core/rules/night/night-order.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import Sentence from '#lib/features/characters/Sentence.svelte';
	import { slot } from '#lib/features/characters/slots.ts';
	import { seatName } from '#lib/features/game/seat-label.ts';
	import type { OpenGame } from '#lib/features/game/session.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import TownChoice from './TownChoice.svelte';
	import TownRing from './TownRing.svelte';

	/**
	 * Moving players between a game's towns (plan M246; Trevor, 2027-01-01: "more precise about where
	 * they arrive to as well"): press a player, then the place between two seats of the other town.
	 * Two towns are side by side, or one at a time where there is no room for both.
	 */
	interface Props {
		open: boolean;
		towns: readonly OpenGame[];
		mode?: GameMode;
		/** The town to start from. */
		from?: number;
		onmove: (moves: PlannedMove[]) => void;
	}
	let { open = $bindable(), towns, mode, from = 0, onmove }: Props = $props();

	let moves = $state.raw<PlannedMove[]>([]);
	let held = $state.raw<PlannedPlace>();
	// svelte-ignore state_referenced_locally
	let sides = $state<[number, number]>([from, from === 0 ? 1 : 0]);
	// svelte-ignore state_referenced_locally
	let small = $state(from);

	$effect.pre(() => {
		if (open) return;
		moves = [];
		held = undefined;
	});

	const games = $derived(towns.map((town) => town.game));
	// Another Storyteller may have changed a town meanwhile.
	const planned = $derived(
		moves.filter((m) => {
			const seat = games[m.from]?.seats[m.seatId];
			return seat && !seat.dead;
		})
	);
	const places = $derived(games.map((_, town) => plannedPlaces(games, planned, town)));
	/** With two towns they stay in order, whichever one is open. */
	const shown = $derived(towns.length > 2 ? sides : ([0, 1] as [number, number]));
	const needed = $derived(mode && games[0] ? movesOnDay(mode, dayNumber(games[0])) : 0);
	const nameOf = (place: Pick<PlannedPlace, 'town' | 'seatId'>) =>
		seatName(games[place.town], place.seatId);

	function press(place: PlannedPlace) {
		if (place.moving) {
			moves = withoutMove(planned, place.seatId);
			return;
		}
		held = held?.seatId === place.seatId ? undefined : place;
		// The table they go to, where only one is in view.
		if (held) small = shown.find((town) => town !== held!.town) ?? small;
	}
	function sit(town: number, after: SeatId) {
		if (!held) return;
		moves = [...planned, { from: held.town, seatId: held.seatId, to: town, after }];
		held = undefined;
	}
	function choose(side: 0 | 1, town: number) {
		const other = sides[1 - side];
		sides[side] = town;
		if (town === other) sides[1 - side] = towns.findIndex((_, i) => i !== town);
	}
	function confirm() {
		onmove(planned);
		open = false;
	}
</script>

{#snippet table(town: number)}
	<div class="table" data-testid="move-town-{town + 1}">
		<TownRing
			{towns}
			places={places[town]}
			{held}
			seating={!!held && held.town !== town}
			onperson={press}
			onplace={(after) => sit(town, after)}
		/>
	</div>
{/snippet}

{#snippet leaving(town: number)}
	<span class="leaving">
		{t('modes.towns.leaving')}
		<CountBadge count={leavingTown(planned, town)} total={needed || undefined} />
	</span>
{/snippet}

<Dialog bind:open title={t('modes.towns.move')} size="max" scroll={false}>
	<div class="move" data-testid="move-players">
		<div class="both">
			{#each shown as town, side (side)}
				<section>
					<div class="head">
						{#if towns.length > 2}
							<TownChoice
								label={t('modes.towns.town', { number: side + 1 })}
								hideLabel
								{town}
								count={towns.length}
								onChange={(next) => choose(side as 0 | 1, next)}
							/>
						{:else}
							<h3>{t('modes.towns.town', { number: town + 1 })}</h3>
						{/if}
						{@render leaving(town)}
					</div>
					{@render table(town)}
				</section>
			{/each}
		</div>
		<div class="one">
			<div class="head">
				<TownChoice
					label={t('modes.towns.all')}
					hideLabel
					town={small}
					count={towns.length}
					onChange={(town) => (small = town)}
				/>
				{@render leaving(small)}
			</div>
			{@render table(small)}
		</div>
		<ul aria-label={t('modes.towns.moves')} data-testid="planned-moves" {@attach moreGlow}>
			{#each planned as move (move.seatId)}
				{@const { game, characters } = towns[move.from]}
				{@const id = trueCharacter(game, move.seatId, characters)}
				{@const beside = besideAfter(places[move.to], move.seatId)}
				<li>
					{#if id}
						<CharacterPiece
							template="badge"
							characterId={id}
							character={characters.get(id)}
							alignment={alignmentOf(game, move.seatId)}
							playerName={game.seats[move.seatId].playerName}
							interactive={false}
						/>
					{/if}
					<span class="to">
						{#if beside}
							<Sentence
								text={t('modes.towns.toBetween', {
									number: move.to + 1,
									one: slot('one'),
									other: slot('other')
								})}
								>{#snippet fill(name)}<PlayerBadge
										name={nameOf(beside[name === 'one' ? 0 : 1])}
									/>{/snippet}</Sentence
							>
						{:else}
							{t('modes.towns.to', { number: move.to + 1 })}
						{/if}
					</span>
					<IconButton
						icon="close"
						label={t('modes.towns.dontMove', { player: seatName(game, move.seatId) })}
						onclick={() => (moves = withoutMove(planned, move.seatId))}
					/>
				</li>
			{:else}
				<NoneState as="li" inline />
			{/each}
		</ul>
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={confirm}
			disabled={!planned.length}
			confirmLabel={planned.length === 1
				? t('modes.towns.moveOne')
				: t('modes.towns.moveCount', { count: planned.length })}
		/>
	{/snippet}
</Dialog>

<style>
	.move {
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		gap: var(--space-3);
		block-size: 100%;
	}
	.both {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-4);
		min-block-size: 0;
	}
	section,
	.one {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		gap: var(--space-2);
		min-block-size: 0;
	}
	section + section {
		padding-inline-start: var(--space-4);
		border-inline-start: 1px solid var(--border);
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		min-block-size: var(--tap-target);
	}
	h3 {
		margin: 0;
		font-size: 1.25rem;
	}
	.leaving {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}
	/* The lowest seats' names hang under the ring. */
	.table {
		position: relative;
		min-block-size: 0;
		margin-block-end: 1.2rem;
	}
	.one {
		display: none;
	}
	/* Room for two moves from the start, and its own scroll past three rows. */
	ul {
		display: grid;
		grid-template-columns: 1fr 1fr;
		align-content: start;
		column-gap: var(--space-4);
		block-size: calc(2 * (var(--tap-target) + 1px)); /* px-ok: the rows' own border */
		margin: 0;
		padding: 0;
		overflow-y: auto;
		border-block-start: 1px solid var(--border);
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-block-size: var(--tap-target);
		border-block-end: 1px solid var(--border);
	}
	.to {
		flex: 1;
	}
	@media (max-width: 40rem) {
		.both {
			display: none;
		}
		.one {
			display: grid;
		}
		ul {
			grid-template-columns: 1fr;
		}
	}
</style>
