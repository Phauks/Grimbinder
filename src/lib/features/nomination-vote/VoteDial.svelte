<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { SeatId } from '#lib/core/model/index.ts';
	import type { PlayerName } from '#lib/core/data/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import {
		plateStyle,
		scenePicture,
		type ClockLook
	} from '#lib/features/nomination-clock/clock-look.ts';
	import TalkLeave from '#lib/features/voice/talks/TalkLeave.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import TalkingNow from './TalkingNow.svelte';
	import { votesShown, type DialPress, type ShownVote } from './vote-clock.ts';

	/**
	 * The clock face in the middle of a vote: the votes so far in large figures, those needed
	 * under them, and round its edge a mark for every player where they sit, which fills as the
	 * count passes them. It turns gold once there are enough votes. A clock from the Workshop puts
	 * its own face and colours under the same count and marks, with a gold glow for enough, or a
	 * second face of its own; its name plate goes behind the name. A scene is a picture for each
	 * stage of the vote in the clock's place, with the count on a pill at its foot.
	 */
	interface Props {
		vote: ShownVote;
		seats: readonly { seatId: SeatId; name: string; votes?: number }[];
		/** Each seat's direction from the middle, in degrees clockwise from straight right. */
		angles: ReadonlyMap<SeatId, number>;
		/** This device's own part in it, on the clock's foot. */
		controls?: Snippet;
		/** Makes the clock a button, with what a tap does next at its foot. */
		press?: DialPress;
		/** A small X on the clock's edge. */
		onCancel?: () => void;
		/** Its look, when it isn't the app's own. */
		clock?: ClockLook;
		/** The clock's width and its foot's size, in px, for what keeps clear of them. */
		width?: number;
		foot?: { w: number; h: number };
	}

	let {
		vote,
		seats,
		angles,
		controls,
		press,
		onCancel,
		clock,
		width = $bindable(0),
		foot = $bindable({ w: 0, h: 0 })
	}: Props = $props();

	const votes = $derived(votesShown(vote, seats));
	const nominee = $derived(seats.find((s) => s.seatId === vote.nominee)?.name as PlayerName);
	const passed = $derived(new Set(vote.order.slice(0, vote.counted)));
	const enough = $derived(!vote.hidden && vote.needed !== undefined && votes >= vote.needed);
	const scene = $derived(
		clock?.scene &&
			(scenePicture(clock.scene, { votes: vote.hidden ? 0 : votes, needed: vote.needed }) ?? '')
	);
	const face = $derived((enough && clock?.enough?.face) || clock?.face);
	const numbers = $derived((enough && clock?.enough?.numbers) || clock?.colors?.numbers);
	const label = $derived(
		vote.hidden
			? t('nomination-vote.hidden')
			: vote.needed === undefined
				? t('nomination-vote.countOnly', { votes })
				: t('nomination-vote.count', { votes, needed: vote.needed })
	);
</script>

<!-- What a tap does next: at the clock's foot, or on a scene's pill beside the count. -->
{#snippet next({ icon }: DialPress)}
	<span class="glyph"><Icon name={icon} weight={icon === 'check' ? 'bold' : 'fill'} /></span>
{/snippet}

<div
	class="dial"
	class:pictured={!!clock?.face}
	class:scene={!!clock?.scene}
	class:own-enough={!!clock?.enough}
	data-enough={enough || undefined}
	style:--face={face && `url(${face})`}
	style:--numbers={numbers}
	style:--marks={clock?.colors?.marks}
	style:--counted={clock?.colors?.counted}
	style:background-image={scene ? `url(${scene})` : undefined}
	bind:clientWidth={width}
>
	{#if !clock?.scene}<svg viewBox="-50 -50 100 100" aria-hidden="true">
			{#each vote.order as seatId (seatId)}
				{@const angle = angles.get(seatId)}
				{#if angle !== undefined}<line
						x1="39"
						x2="45"
						transform="rotate({angle})"
						data-passed={passed.has(seatId) || undefined}
						data-hand={vote.hands.includes(seatId) || undefined}
					/>{/if}
			{/each}
		</svg>{/if}
	<div class="talk"><span class="leave"><TalkLeave /></span><TalkingNow {seats} /></div>
	{#if nominee}<span
			class="nominee"
			class:plated={!!clock?.plate}
			style={clock?.plate && plateStyle(clock.plate)}><PlayerBadge name={nominee} /></span
		>{/if}
	<span
		class="count"
		data-press={!!press || undefined}
		role="status"
		aria-label={label}
		data-testid="vote-count"
	>
		{#if vote.hidden}<span class="votes"><Icon name="vote" /></span>{:else}
			<span class="votes">{votes}</span>
			{#if vote.needed !== undefined}<span class="needed"
					>{t('nomination-vote.needed', { needed: vote.needed })}</span
				>{/if}
		{/if}
		{#if press && clock?.scene}{@render next(press)}{/if}
	</span>
	{#if press}<button
			type="button"
			class="press"
			aria-label={press.label}
			title={press.label}
			data-testid="vote-press"
			onclick={press.act}
			>{#if !clock?.scene}{@render next(press)}{/if}</button
		>{/if}
	{#if onCancel}<span class="cancel"
			><IconButton icon="close" label={t('common.cancel')} onclick={onCancel} /></span
		>{/if}
	{#if controls}<div class="controls" bind:clientWidth={foot.w} bind:clientHeight={foot.h}>
			{@render controls()}
		</div>{/if}
</div>

<style>
	.dial {
		position: relative;
		display: grid;
		place-items: center;
		/* A token's worth on a phone, so it lies between the reminders; larger where there is room. */
		--dial: max(calc(5.25 * var(--u)), calc(0.2 * var(--board)));
		inline-size: var(--dial);
		block-size: var(--dial);
		border-radius: 50%;
		background: radial-gradient(circle at 50% 35%, var(--surface-raised), var(--surface));
		box-shadow:
			inset 0 0 0 calc(0.125 * var(--u)) var(--heading),
			var(--shadow);
		color: var(--on-surface);
		transition:
			background-color var(--duration-slow),
			color var(--duration-slow);
	}
	.dial[data-enough] {
		background: var(--heading);
		color: var(--surface);
	}
	svg {
		position: absolute;
		inset: 0;
	}
	line {
		stroke: currentcolor;
		stroke-width: 3;
		stroke-linecap: round;
		opacity: 0.25;
	}
	line[data-hand] {
		opacity: 0.6;
	}
	line[data-passed][data-hand] {
		stroke: var(--heading);
		stroke-width: 6;
		opacity: 1;
	}
	.dial[data-enough] line[data-passed][data-hand] {
		stroke: var(--surface);
	}
	/* A clock of someone's own: the app only writes on it, inside its rim. */
	.dial.pictured {
		background: var(--face) center / cover no-repeat;
		box-shadow: var(--shadow);
		color: var(--numbers);
	}
	.dial.pictured[data-enough] {
		box-shadow:
			0 0 0 calc(0.16 * var(--u)) var(--heading),
			0 0 calc(1.2 * var(--u)) calc(0.3 * var(--u)) var(--heading);
	}
	/* Its own face says so. */
	.dial.pictured.own-enough[data-enough] {
		box-shadow: var(--shadow);
	}
	.dial.pictured svg {
		color: var(--marks);
	}
	.dial.pictured line[data-passed][data-hand] {
		stroke: var(--counted);
	}
	/* A scene in the clock's place, larger than one, with the count on a pill at its foot. */
	.dial.scene {
		inline-size: calc(1.5 * var(--dial));
		block-size: calc(1.5 * var(--dial));
		place-items: end center;
		border-radius: 0;
		background: center / contain no-repeat;
		box-shadow: none;
		color: var(--on-surface);
	}
	.dial.scene .count {
		display: flex;
		align-items: baseline;
		gap: 0.3em;
		padding: 0.2em 0.7em;
		border-radius: var(--radius-full);
		background: var(--surface);
		box-shadow:
			inset 0 0 0 calc(0.125 * var(--u)) var(--heading),
			var(--shadow);
		translate: 0 25%;
	}
	.dial.scene .glyph {
		align-self: center;
		--icon-size: calc(0.2 * var(--dial));
	}
	.dial.scene[data-enough] .count {
		background: var(--heading);
		color: var(--surface);
	}
	.dial.scene .votes {
		font-size: calc(0.24 * var(--dial));
		--icon-size: calc(0.24 * var(--dial));
	}
	.dial.scene .needed {
		font-size: max(0.95rem, calc(0.15 * var(--dial)));
	}
	/* The whole face is the button; its next step sits under the count, clear of the name. */
	.press {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: end center;
		padding: 0 0 calc(0.09 * var(--dial));
		border: 0;
		border-radius: 50%;
		background: none;
		color: var(--heading);
		cursor: pointer;
	}
	.dial[data-enough] .press {
		color: inherit;
	}
	.glyph {
		display: grid;
		--icon-size: calc(0.2 * var(--dial));
	}
	.dial.pictured .press {
		padding-block-end: calc(0.17 * var(--dial));
		color: inherit;
	}
	.dial.pictured .glyph {
		--icon-size: calc(0.15 * var(--dial));
	}
	.count[data-press] {
		translate: 0 calc(-0.06 * var(--dial));
	}
	/* On the clock's edge: its full tap target reaches outwards, so a tap on the face is never it. */
	.cancel {
		position: absolute;
		inset-block-end: calc(-1 * var(--u));
		inset-inline-end: calc(-1 * var(--u));
		display: grid;
		place-items: center;
	}
	.cancel::before {
		content: '';
		position: absolute;
		inline-size: calc(1.6 * var(--u));
		block-size: calc(1.6 * var(--u));
		border-radius: 50%;
		background: var(--surface-raised);
		box-shadow: var(--button-ring);
	}
	.cancel :global(.icon-button) {
		position: relative;
		--icon-size: 0.9rem;
	}
	.nominee {
		position: absolute;
		inset-block-start: 0;
		translate: 0 -50%;
		font-size: 1rem;
	}
	/* The picture is the plate, so the name's own pill goes. */
	.nominee.plated {
		display: grid;
		align-items: center;
		/* Taller than the pill, so it sits higher, clear of the count. */
		translate: 0 -75%;
		/* As wide as the name needs with the plate's ends beside it, wider than the clock if so. */
		inline-size: max-content;
		max-inline-size: calc(2 * var(--dial));
		block-size: var(--plate-height);
		border: 0 solid transparent;
	}
	.nominee.plated > :global(.player-badge) {
		padding-inline: 0;
		background: none;
		box-shadow: none;
		color: var(--plate-text);
	}
	.count {
		display: grid;
		justify-items: center;
		line-height: 1;
	}
	.votes {
		font-size: calc(0.38 * var(--dial));
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		--icon-size: calc(0.38 * var(--dial));
	}
	.needed {
		font-size: max(0.95rem, calc(0.15 * var(--dial)));
		font-weight: 600;
		opacity: 0.8;
	}
	.dial.pictured .votes {
		font-size: calc(0.33 * var(--dial));
	}
	.dial.pictured .needed {
		font-size: max(0.8rem, calc(0.115 * var(--dial)));
		opacity: 1;
	}
	/* Above the name on the clock's top: who can talk, and out of a private talk, whose middle
	   a vote takes. */
	.talk {
		position: absolute;
		inset-block-end: calc(100% + 0.6 * var(--u));
		display: grid;
		justify-items: center;
		gap: var(--space-2);
	}
	.leave {
		border-radius: var(--radius-full);
		background: var(--surface-raised);
		--button-radius: var(--radius-full);
	}
	.controls {
		position: absolute;
		inset-block-start: calc(100% - 0.75 * var(--u));
		display: flex;
		align-items: center;
		white-space: nowrap;
		border-radius: var(--radius-full);
		background: var(--surface-raised);
		--button-radius: var(--radius-full);
	}
</style>
