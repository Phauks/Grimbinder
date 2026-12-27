<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { SeatId } from '#lib/core/model/index.ts';
	import type { PlayerName } from '#lib/core/data/index.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import {
		plateStyle,
		scenePicture,
		type ClockLook
	} from '#lib/features/nomination-clock/clock-look.ts';
	import CallFaceView from '#lib/features/voice/CallFaceView.svelte';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import { clockFace } from '#lib/features/voice/storyteller-face.ts';
	import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
	import TalkLeave from '#lib/features/voice/talks/TalkLeave.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import TalkingNow from './TalkingNow.svelte';
	import SaloonFace from './SaloonFace.svelte';
	import { votesShown, type DialPress, type ShownVote } from './vote-clock.ts';
	import { voteTally, type VoteBlock, type VoteSeat } from './vote-tally.ts';
	import VoteRim from './VoteRim.svelte';
	import VoteSign from './VoteSign.svelte';

	/**
	 * The clock face in the middle of a vote: the votes so far in large figures, and round its edge
	 * a mark for every player where they sit, which lights as the count passes them (VoteRim). Above
	 * it is who nominated whom; a sign beside it says how many votes are needed and how many players
	 * are alive (VoteSign), under it, or over it where this device's own `controls` are under it. In
	 * a call the Storyteller is the face of the clock, with the count on its foot (Trevor,
	 * 2026-12-24: their video "should not disappear during nomination"); a clock with a face of its
	 * own has them small on its edge. A nomination starts with 3, 2, 1 on it. It glows, and the sign
	 * turns gold, once there are enough votes. A clock from the Workshop puts its own face and
	 * colours under the same count and marks, and may have a second face for enough; its name plate
	 * goes behind the name. A scene is a picture for each stage of the vote in the clock's place,
	 * with the count on a pill at its foot.
	 */
	interface Props {
		vote: ShownVote;
		seats: readonly VoteSeat[];
		/** Who is on the block, for how many votes it takes to beat them. */
		block?: VoteBlock;
		/** Each seat's direction from the middle, in degrees clockwise from straight right. */
		angles: ReadonlyMap<SeatId, number>;
		/** This device's own part in it, under the clock. */
		controls?: Snippet;
		/** Makes the clock a button, with what a tap does next at its foot. */
		press?: DialPress;
		/** A small X on the clock's edge. */
		onCancel?: () => void;
		/** Its look, when it isn't the app's own. */
		clock?: ClockLook;
		/** The 3, 2, 1 at the start of the nomination, then 0. */
		countdown?: number;
		/** The clock's width and the size of what is over and under it, in px, for what keeps clear. */
		width?: number;
		over?: { w: number; h: number };
		under?: { w: number; h: number };
	}

	let {
		vote,
		seats,
		block,
		angles,
		controls,
		press,
		onCancel,
		clock,
		countdown = 0,
		width = $bindable(0),
		over = $bindable({ w: 0, h: 0 }),
		under = $bindable({ w: 0, h: 0 })
	}: Props = $props();

	const votes = $derived(votesShown(vote));
	const nameOf = (id?: SeatId) => seats.find((s) => s.seatId === id)?.name as PlayerName;
	const nominee = $derived(nameOf(vote.nominee));
	const nominator = $derived(nameOf(vote.nominator));
	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);
	const host = $derived(clockFace(call));
	const own = $derived(!clock?.face && !clock?.scene);
	/** The app's own clock has the Storyteller for its face. */
	const faced = $derived(!!host && own);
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
				? t('nomination-vote.countOnly', { count: votes })
				: t('nomination-vote.count', { count: votes, needed: vote.needed })
	);
	const tally = $derived(voteTally(vote, seats, block));
	/** Over the clock, so Raise hand stays right under it. */
	const signOver = $derived(!!controls && !vote.outcome);
	/** On the clock's foot with the count, on the Storyteller's own face. */
	const signOnFoot = $derived(faced && !signOver);
</script>

<!-- What a tap does next: at the clock's foot, or on a pill beside the count. -->
{#snippet next({ icon }: DialPress)}
	<span class="glyph"><Icon name={icon} weight={icon === 'check' ? 'bold' : 'fill'} /></span>
{/snippet}

{#snippet sign()}<VoteSign {tally} beats={tally.beats && nameOf(tally.beats)} {enough} />{/snippet}

<div
	class="dial"
	class:own
	class:pictured={!!clock?.face}
	class:scene={!!clock?.scene}
	class:faced
	class:starting={countdown > 0}
	class:own-enough={!!clock?.enough}
	data-enough={enough || undefined}
	style:--face={face && `url(${face})`}
	style:--numbers={numbers}
	style:--marks={clock?.colors?.marks}
	style:--counted={clock?.colors?.counted}
	style:background-image={scene ? `url(${scene})` : undefined}
	bind:clientWidth={width}
>
	{#if own}<SaloonFace plain={faced} />{/if}
	{#if call && host}<span class="host" data-testid="vote-host"
			><CallFaceView face={host} speaking={call.speaking.includes(STORYTELLER)} bare /></span
		>{/if}
	{#if !clock?.scene}<VoteRim {vote} {angles} style={own ? 'bulbs' : clock?.rim} />{/if}
	<div class="over">
		<div class="talk"><span class="leave"><TalkLeave /></span><TalkingNow {seats} /></div>
		<div class="top" bind:clientWidth={over.w} bind:clientHeight={over.h}>
			{#if nominee && !vote.outcome}<span
					class="nominee"
					class:pair={!!nominator && !clock?.plate}
					class:plated={!!clock?.plate}
					style={clock?.plate && plateStyle(clock.plate)}
					>{#if nominator && !clock?.plate}<PlayerBadge name={nominator} /><svg
							class="to"
							viewBox="0 0 24 12"
							role="img"
							aria-label={t('nomination-vote.nominated')}><path d="M1 6H21M16 1l5.5 5-5.5 5" /></svg
						>{/if}<PlayerBadge name={nominee} /></span
				>{/if}
			{#if signOver}<span class="board" data-enough={enough || undefined}>{@render sign()}</span
				>{/if}
		</div>
	</div>
	{#if countdown}<span class="countdown" role="timer" data-testid="vote-countdown"
			>{intl.number(countdown)}</span
		>{/if}
	<div
		class="count"
		class:board={faced || !!clock?.scene}
		class:card={signOnFoot}
		data-enough={enough || undefined}
	>
		<span class="tally" role="status" aria-label={label} data-testid="vote-count"
			>{#if vote.hidden}<span class="votes"><Icon name="vote" /></span>{:else}<span class="votes"
					>{votes}</span
				><span class="word">{t('nomination-vote.log.votes', { count: votes })}</span
				>{/if}{#if press && !vote.outcome && (faced || clock?.scene)}{@render next(
					press
				)}{/if}</span
		>
		{#if signOnFoot}{@render sign()}{/if}
	</div>
	{#if press}<button
			type="button"
			class="press"
			aria-label={press.label}
			title={press.label}
			data-testid="vote-press"
			disabled={press.disabled}
			onclick={press.act}
			>{#if !clock?.scene && !faced && !vote.outcome}{@render next(press)}{/if}</button
		>{/if}
	{#if onCancel}<span class="cancel"
			><IconButton icon="close" label={t('common.cancel')} onclick={onCancel} /></span
		>{/if}
	<div class="under" bind:clientWidth={under.w} bind:clientHeight={under.h}>
		{#if !signOver && !signOnFoot}<span class="board" data-enough={enough || undefined}
				>{@render sign()}</span
			>{/if}
		{#if controls}<div class="controls">{@render controls()}</div>{/if}
	</div>
</div>

<style>
	.dial {
		position: relative;
		display: grid;
		place-items: center;
		/* A token's worth on a phone, so it lies between the reminders; larger where there is room. */
		--dial: max(calc(5.5 * var(--u)), calc(0.25 * var(--board)));
		--dial-text: max(0.85rem, calc(0.1 * var(--dial)));
		inline-size: var(--dial);
		block-size: var(--dial);
		border-radius: 50%;
		box-shadow: var(--shadow);
		transition: box-shadow var(--duration-slow);
	}
	.dial.own {
		--marks: var(--heading);
		color: var(--on-token);
	}
	.dial[data-enough]:not(.scene) {
		box-shadow:
			0 0 0 calc(0.16 * var(--u)) var(--heading),
			0 0 calc(1.2 * var(--u)) calc(0.3 * var(--u)) var(--heading);
	}
	/* The brass is its edge already. */
	.dial.own[data-enough] {
		box-shadow: 0 0 calc(1.2 * var(--u)) calc(0.3 * var(--u)) var(--heading);
	}
	/* The Storyteller, inside the marks, with the count and what a tap does next on the clock's foot. */
	.host {
		position: absolute;
		pointer-events: none;
	}
	.dial.faced {
		--dial: max(calc(6.5 * var(--u)), calc(0.28 * var(--board)));
		--dial-text: max(0.85rem, calc(0.09 * var(--dial)));
		place-items: end center;
	}
	.dial.faced .host {
		inset: 16%;
		transition: filter var(--duration-slow);
	}
	.dial.faced.starting .host {
		filter: brightness(0.4);
	}
	/* A clock with a face of its own keeps it: the Storyteller is small on its edge. */
	.dial:not(.faced) .host {
		inset-block-start: 50%;
		inset-inline-end: calc(100% - 0.12 * var(--dial));
		inline-size: calc(0.45 * var(--dial));
		translate: 0 -50%;
		border-radius: 50%;
		box-shadow: 0 0 0 calc(0.125 * var(--u)) var(--heading);
	}
	.countdown {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		font-size: calc(0.5 * var(--dial));
		font-weight: 800;
		font-variant-numeric: tabular-nums;
		line-height: 1;
	}
	/* Over the Storyteller, darkened. */
	.dial.faced .countdown {
		color: var(--on-surface);
	}
	/* The 3, 2, 1 is in the count's place, unless that is on the clock's foot. */
	.dial.starting:not(.faced, .scene) :is(.count, .glyph) {
		visibility: hidden;
	}
	/* A clock of someone's own: the app only writes on it, inside its rim. */
	.dial.pictured {
		background: var(--face) center / cover no-repeat;
		color: var(--numbers);
	}
	/* Its own face says so. */
	.dial.pictured.own-enough[data-enough] {
		box-shadow: var(--shadow);
	}
	/* A scene in the clock's place, larger than one, with the count on a pill at its foot. */
	.dial.scene {
		--dial: max(calc(5.25 * var(--u)), calc(0.2 * var(--board)));
		inline-size: calc(1.5 * var(--dial));
		block-size: calc(1.5 * var(--dial));
		place-items: end center;
		border-radius: 0;
		background: center / contain no-repeat;
		box-shadow: none;
	}
	/* Words on the board beside the clock, or on its foot. */
	.board {
		padding: 0.3em 0.8em;
		border-radius: var(--radius-full);
		background: var(--surface);
		box-shadow:
			inset 0 0 0 calc(0.09 * var(--u)) var(--heading),
			var(--shadow);
		color: var(--on-surface);
		font-size: var(--dial-text);
		transition:
			background-color var(--duration-slow),
			color var(--duration-slow);
	}
	.board[data-enough] {
		background: var(--heading);
		color: var(--surface);
		--sign-line: currentcolor;
	}
	/* Over the clock's own picture, whatever came before it. */
	.count {
		position: relative;
		display: grid;
		justify-items: center;
		line-height: 1;
	}
	.count.board {
		translate: 0 45%;
	}
	/* With the sign: most of it hangs under the clock, clear of the Storyteller's face. */
	.count.card {
		border-radius: var(--radius-md);
		translate: 0 60%;
	}
	.dial.scene .count {
		translate: 0 25%;
	}
	.tally {
		display: grid;
		justify-items: center;
	}
	.count.board .tally {
		display: flex;
		align-items: baseline;
		gap: 0.3em;
	}
	.votes {
		font-size: calc(0.31 * var(--dial));
		font-weight: 800;
		font-variant-numeric: tabular-nums;
		line-height: 0.95;
		--icon-size: calc(0.31 * var(--dial));
	}
	.word {
		font-size: max(0.75rem, calc(0.095 * var(--dial)));
		font-weight: 700;
	}
	.count.board .votes {
		font-size: calc(0.2 * var(--dial));
		--icon-size: calc(0.2 * var(--dial));
	}
	.count.board .word {
		font-size: 1.1em;
	}
	/* The whole face is the button; its next step sits under the count. */
	.press {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: end center;
		padding: 0 0 calc(0.185 * var(--dial));
		border: 0;
		border-radius: 50%;
		background: none;
		color: inherit;
		cursor: pointer;
	}
	.press:disabled {
		cursor: default;
	}
	.glyph {
		display: grid;
		--icon-size: calc(0.13 * var(--dial));
	}
	.count.board .glyph {
		align-self: center;
		--icon-size: calc(0.15 * var(--dial));
	}
	/* Room for the next step under it. */
	.dial:has(.press .glyph) .count {
		translate: 0 calc(-0.075 * var(--dial));
	}
	/* On the clock's edge: its full tap target reaches outwards, so a tap on the face is never it. */
	.cancel {
		position: absolute;
		inset-block-start: calc(0.2 * var(--u));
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
	.over,
	.top,
	.under {
		display: grid;
		justify-items: center;
	}
	.over,
	.under {
		position: absolute;
		inline-size: max-content;
	}
	.over {
		inset-block-end: calc(100% + 0.25 * var(--u));
		gap: calc(0.35 * var(--u));
	}
	.top {
		gap: calc(0.2 * var(--u));
	}
	.under {
		inset-block-start: calc(100% + 0.25 * var(--u));
		gap: calc(0.25 * var(--u));
	}
	/* Clear of the count on the clock's foot. */
	.dial:is(.faced, .scene) .under {
		inset-block-start: calc(100% + 0.12 * var(--dial) + 0.3 * var(--u));
	}
	/* Who nominated whom, on one plate. */
	.pair {
		display: flex;
		align-items: center;
		gap: 0.15em;
		padding: 0.15em;
		border-radius: var(--radius-full);
		background: var(--surface);
		box-shadow: var(--shadow);
		color: var(--on-surface);
		white-space: nowrap;
	}
	.to {
		inline-size: 1.5em;
		block-size: 0.75em;
		fill: none;
		stroke: currentcolor;
		stroke-width: 2.4;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	/* The picture is the plate, so the name's own pill goes. */
	.nominee.plated {
		display: grid;
		align-items: center;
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
	/* Who can talk, and out of a private talk, whose middle a vote takes. */
	.talk {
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
		display: flex;
		align-items: center;
		white-space: nowrap;
		border-radius: var(--radius-full);
		background: var(--surface-raised);
		--button-radius: var(--radius-full);
	}
</style>
