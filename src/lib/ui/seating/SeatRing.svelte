<script lang="ts" module>
	import type { AvatarId } from '#lib/core/avatars/index.ts';

	/** A short word on a seat: what its player is or has just done. */
	export interface SeatMark {
		text: string;
		/** In the accent colour (an office, whose turn it is), outlined in it, ticked, or faded. */
		kind?: 'now' | 'asked' | 'done' | 'off';
		/** A picture before its words (a link, or one of the app's own). */
		picture?: string;
	}

	export interface RingSeat {
		name: string;
		/** Its seat number, where the ring is turned so that isn't its place in it. */
		number?: number;
		dead?: boolean;
		marks?: readonly SeatMark[];
		/** The table waits on this seat: its token is ringed. */
		acting?: boolean;
		/** Chosen (a vote, an answer); leave out for a seat that is tapped, not chosen. */
		picked?: boolean;
		/** Can't be tapped now, and faded, while others can. */
		disabled?: boolean;
		/** This phone's own player: never faded, as they are still in the game. */
		own?: boolean;
		/** The player's avatar in place of the seat's number, and their own picture (a link). */
		avatar?: AvatarId;
		picture?: string;
		/** Their connection is slow in the call: signal bars before their name. */
		slow?: boolean;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import PlayerBadge from './PlayerBadge.svelte';
	import SeatDisc from './SeatDisc.svelte';
	import { DEFAULT_SEAT_LAYOUT, seatPoints } from './seat-layout.ts';
	import { putDown } from './put-down.ts';
	import { ringRoom, type MiddlePart } from './ring-room.ts';

	/**
	 * The players round the table for a game with no grim (Trevor, 2026-12-22, picked "A Seats
	 * round the table"): each a numbered token with their name under it and what they are doing
	 * now, and the game's own middle (a clock, the words, the tracks). It fills the
	 * positioned box it is put in. With `onseat` a seat is the answer: tapping one votes, or says who spoke. A crowded
	 * ring (a big group on a phone) draws smaller tokens and keeps each mark on the token's
	 * corner, so no seat covers its neighbour.
	 */
	interface Props {
		seats: readonly RingSeat[];
		onseat?: (seat: number) => void;
		/** The middle of the table. */
		children?: Snippet;
		/**
		 * What goes over a seat's token, in a call the player's face, told whether it covers it
		 * (SeatDisc's camera). With it the tokens are as big as the ring allows. Keep buttons out
		 * of it: with `onseat` the seat is one.
		 */
		face?: Snippet<[seat: number, covers: boolean]>;
		/**
		 * What a seat has put down in front of it (a card played), drawn between it and the
		 * middle, the size the ring has room for. `downWide` is how many of its own widths it takes.
		 */
		down?: Snippet<[seat: number]>;
		downWide?: number;
		/**
		 * What lies at a seat's corner, towards the middle (a vote): told whether it is too small
		 * there for words. With it, marks stay under the names, or over the tokens of a ring with
		 * no room there.
		 */
		corner?: Snippet<[seat: number, small: boolean]>;
		/**
		 * What the middle is made of at a width, where its height follows from it: `--centre-fit`
		 * is then the widest that stays clear of the seats.
		 */
		centreFit?: (width: number) => readonly MiddlePart[];
		/** Each seat's test id is this and its number, `<testid>-0`. */
		testid?: string;
	}

	let {
		seats,
		onseat,
		children,
		face,
		down,
		downWide = 1,
		corner,
		centreFit,
		testid = 'ring-seat'
	}: Props = $props();

	let width = $state(0);
	let height = $state(0);
	const points = $derived(
		seatPoints(
			seats.map((_, i) => `seat-${i}`),
			DEFAULT_SEAT_LAYOUT,
			{ width: width || 1, height: height || 1 }
		)
	);
	const room = $derived(ringRoom(points, { width, height }, !!face, centreFit));
	const lies = $derived(down && putDown(points, { width, height }, room, downWide));
</script>

{#snippet seatBody(seat: RingSeat, index: number)}
	<SeatDisc
		size={room.disc}
		name={seat.name}
		number={seat.number ?? index + 1}
		dead={seat.dead}
		avatar={seat.avatar}
		picture={seat.picture}
		role={seat.picked ? 'both' : seat.acting ? 'source' : undefined}
		nameBelow
		camera={face ? seatFace : undefined}
	/>
	{#snippet seatFace(covers: boolean)}{@render face?.(index, covers)}{/snippet}
	<span class="name"><PlayerBadge name={seat.name} slow={seat.slow} /></span>
	{#if corner}<span
			class="laid"
			class:raised={room.crowded}
			class:right={(points[index]?.x ?? 0) > 50}>{@render corner(index, room.crowded)}</span
		>{/if}
	<span
		class="marks"
		class:small={corner && room.crowded}
		class:over={corner && room.crowded && !room.underName}
		class:corner={!corner && room.crowded}
		class:right={(points[index]?.x ?? 0) > 50}
	>
		{#each seat.marks ?? [] as mark (mark.text)}
			<span class="mark" data-kind={mark.kind}
				>{#if mark.kind === 'done'}<Icon name="check" />{/if}{#if mark.picture}<img
						src={mark.picture}
						alt=""
						referrerpolicy="no-referrer"
					/>{/if}<span class="text">{mark.text}</span></span
			>
		{/each}
	</span>
{/snippet}

<div
	class="ring"
	bind:clientWidth={width}
	bind:clientHeight={height}
	style:--name-room="{room.name}px"
	style:--disc="{room.disc}px"
	style:--centre="{room.centre}px"
	style:--centre-fit="{room.fitted}px"
	style:--centre-shift="{room.shift}px"
	style:--centre-height="{room.centreHeight}px"
	style:--core-height="{room.coreHeight}px"
>
	{#each seats as seat, index (index)}
		{#if onseat}
			<button
				type="button"
				class="seat"
				style:left="{points[index]?.x}%"
				style:top="{points[index]?.y}%"
				aria-pressed={seat.picked}
				disabled={seat.disabled}
				data-testid="{testid}-{index}"
				data-acting={seat.acting || undefined}
				data-own={seat.own || undefined}
				onclick={() => onseat(index)}>{@render seatBody(seat, index)}</button
			>
		{:else}
			<div
				class="seat"
				style:left="{points[index]?.x}%"
				style:top="{points[index]?.y}%"
				data-testid="{testid}-{index}"
				data-acting={seat.acting || undefined}
			>
				{@render seatBody(seat, index)}
			</div>
		{/if}
	{/each}
	{#if down && lies}
		{#each seats.keys() as index (index)}
			<div
				class="down"
				style:left="{lies.at[index]?.x}%"
				style:top="{lies.at[index]?.y}%"
				style:width="{lies.width}px"
			>
				{@render down(index)}
			</div>
		{/each}
	{/if}
	{#if children}<div class="centre">{@render children()}</div>{/if}
</div>

<style>
	/* Fills the positioned box it is put in, whatever gave that its height. */
	.ring {
		position: absolute;
		inset: 0;
	}
	/* Placed by its token's middle, so a mark coming or going moves nothing. */
	.seat {
		position: absolute;
		translate: -50% calc(var(--disc) / -2);
		display: grid;
		justify-items: center;
		min-width: var(--tap-target);
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
	}
	button.seat {
		cursor: pointer;
	}
	button.seat:disabled {
		cursor: default;
	}
	/* The seat the table waits on stays plain to see, even when it isn't the one to tap. */
	button.seat:disabled:not([data-acting], [data-own]) {
		opacity: 0.45;
	}
	/* Over the token's foot, as the name badge on the grim's tokens. */
	.name {
		position: relative;
		z-index: var(--z-above);
		display: grid;
		justify-items: center;
		max-width: var(--name-room);
		margin-top: -0.6rem; /* overlap-ok: the name sits on the token's rim, as on the grim */
		font-size: 0.95rem;
	}
	.marks {
		position: absolute;
		top: 100%;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.2rem;
		width: max-content;
		/* Two marks go one under the other sooner than over a neighbour or off the screen. */
		max-width: min(9rem, var(--name-room));
		padding-top: 0.15rem;
	}
	.mark {
		display: inline-flex;
		align-items: center;
		gap: 0.15em;
		padding: 0.05em 0.5em;
		border-radius: var(--radius-full);
		background: var(--surface-raised);
		box-shadow: var(--button-ring);
		font-size: 0.75rem;
		white-space: nowrap;
		--icon-size: 1em;
	}
	.mark[data-kind='now'] {
		background: var(--accent);
		color: var(--on-accent);
	}
	.mark[data-kind='asked'] {
		box-shadow: inset 0 0 0 0.1rem var(--accent);
		color: var(--accent);
	}
	.mark img {
		width: 1.1em;
		height: 1.1em;
		object-fit: contain;
	}
	.mark[data-kind='off'] {
		opacity: 0.7;
		font-style: italic;
	}
	.small {
		padding-top: 0.05rem;
	}
	.small .mark {
		padding: 0 0.35em;
		font-size: 0.7rem;
	}
	.marks.over {
		z-index: var(--z-above);
		top: -0.6rem;
	}
	/* At the token's side that faces the middle, clear of the name under it. */
	.laid {
		position: absolute;
		z-index: var(--z-above);
		top: calc(var(--disc) * 0.1);
		left: calc(50% + var(--disc) * 0.34);
		width: max(calc(var(--disc) * 0.44), 1.15rem);
		rotate: 6deg;
	}
	/* Over the number of a small token, so its name stays clear. */
	.laid.raised {
		top: -0.35rem;
	}
	.laid.right {
		right: calc(50% + var(--disc) * 0.32);
		left: auto;
		rotate: -6deg;
	}
	/* Crowded: on the token's corner towards the middle, a tick alone where there is one. */
	.marks.corner {
		z-index: var(--z-above);
		top: -0.4rem;
		left: calc(50% + var(--disc) * 0.2);
		flex-wrap: nowrap;
		max-width: none;
		padding: 0;
	}
	.marks.corner.right {
		right: calc(50% + var(--disc) * 0.2);
		left: auto;
	}
	.corner .mark {
		padding: 0.05em 0.35em;
		font-size: 0.7rem;
	}
	.corner .mark[data-kind='done'] {
		padding: 0.2em;
	}
	.corner .mark[data-kind='done'] .text {
		position: absolute;
		width: 1px; /* px-ok: for screen readers only, as .visually-hidden */
		height: 1px; /* px-ok: as above */
		overflow: hidden;
		clip-path: inset(50%);
	}
	.down {
		position: absolute;
		translate: -50% -50%;
	}
	.centre {
		position: absolute;
		inset: calc(50% + var(--centre-shift)) auto auto 50%;
		translate: -50% -50%;
		display: grid;
		justify-items: center;
		gap: var(--space-2);
		width: var(--centre);
		text-align: center;
	}
</style>
