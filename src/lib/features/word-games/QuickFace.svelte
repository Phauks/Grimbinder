<script lang="ts">
	import { countOf, type QuickTurn } from '#lib/core/word-games/quick.ts';
	import type { QuickRules } from '#lib/core/data/ruleset/read-quick.ts';
	import { clockLeft } from '#lib/core/word-games/table.ts';
	import { tiltReader } from '#lib/core/word-games/tilt.ts';
	import { keepScreenAwake } from '#lib/features/day/timer-wake-lock.ts';
	import { vibrate } from '#lib/features/sound/sound.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { formatClock } from './clock-text.ts';
	import { watchTilt } from './tilt-sensor.ts';

	/**
	 * The phone on the guesser's forehead (Trevor, 2026-12-22): the whole screen is the word, for
	 * the others to read from across the room. It counts down 3, 2, 1, then shows each word;
	 * tilting the screen to the floor is Got it, to the ceiling is Pass, and the two halves along
	 * the bottom do the same with a tap. It is always drawn along the phone's long side, so it
	 * reads right with the phone's rotation locked too, turned the way the phone is held.
	 */
	interface Props {
		rules: QuickRules;
		name: string;
		category?: string;
		seconds: number;
		turn: QuickTurn;
		/** The count is over: the clock starts and the first word shows. */
		onstart: () => void;
		onmark: (got: boolean) => void;
		ontimeup: () => void;
		/** Ends the turn early, or leaves before it has started. */
		onleave: () => void;
	}

	let { rules, name, category, seconds, turn, onstart, onmark, ontimeup, onleave }: Props =
		$props();

	/** How long Got it or Pass fills the screen before the next word. */
	const FLASH = 650;
	const playing = $derived(turn.phase === 'play');

	let dialog = $state<HTMLDialogElement>();
	let beat = $state(3);
	let flash = $state<'got' | 'pass'>();
	let turned = $state<1 | -1>(1);
	let now = $state(Date.now());
	const left = $derived(clockLeft(turn.clock, now));
	const word = $derived(turn.word ?? '');
	/** Roughly how many letters share a line: a long name breaks in two. */
	const letters = $derived(
		word.length <= 12
			? Math.max(4, word.length)
			: Math.max(...word.split(/\s+/).map((w) => w.length), Math.ceil(word.length / 2) + 2)
	);

	$effect(() => {
		dialog?.showModal();
		// Not the first button, whose focus ring would show on the forehead.
		dialog?.focus();
		keepScreenAwake(true, 'quick-game');
		return () => keepScreenAwake(false, 'quick-game');
	});

	$effect(() => {
		if (playing) return;
		const tick = setInterval(() => {
			if (beat > 1) beat--;
			else {
				clearInterval(tick);
				onstart();
			}
		}, 1000);
		return () => clearInterval(tick);
	});

	$effect(() => {
		if (!playing) return;
		now = Date.now();
		const tick = setInterval(() => (now = Date.now()), 250);
		return () => clearInterval(tick);
	});
	$effect(() => {
		if (!playing || left > 0) return;
		if (preferences.current.timerVibrate) vibrate();
		ontimeup();
	});

	let ending: ReturnType<typeof setTimeout> | undefined;
	$effect(() => () => clearTimeout(ending));
	function mark(got: boolean) {
		if (!playing || flash) return;
		flash = got ? 'got' : 'pass';
		ending = setTimeout(() => (flash = undefined), FLASH);
		onmark(got);
	}

	$effect(() => {
		const read = tiltReader();
		return watchTilt(({ facing, side }) => {
			if (Math.abs(side) > 0.6) turned = side > 0 ? 1 : -1;
			const tilt = read(facing);
			if (tilt) mark(tilt === 'down');
		});
	});
</script>

{#snippet half(got: boolean)}
	<button type="button" disabled={!playing || !!flash} onclick={() => mark(got)}
		><Icon name={got ? 'check' : 'close'} />
		{got ? t('word-games.gotIt') : t('word-games.passWord')}</button
	>
{/snippet}

<dialog
	bind:this={dialog}
	class="face"
	data-flash={flash}
	data-testid="{rules.id}-face"
	tabindex="-1"
	aria-label={rules.name}
	oncancel={(event) => {
		event.preventDefault();
		onleave();
	}}
>
	<div class="long" style:--turned="{turned * 90}deg">
		<div class="top">
			<span class="clock" data-testid="{rules.id}-clock"
				>{playing ? formatClock(left) : (category ?? '')}</span
			>
			<button type="button" class="leave" data-way-back onclick={onleave}
				>{playing ? t('word-games.endTurn') : t('common.cancel')}</button
			>
			<span class="count" data-testid="{rules.id}-got"
				>{#if playing}<Icon name="check" />
					{countOf(turn.words, true)}{:else}{formatClock(seconds * 1000)}{/if}</span
			>
		</div>
		<div class="middle" style:--letters={flash ? 7 : letters} aria-live="polite">
			{#if !playing}
				<span class="small">{t('word-games.onForehead', { name })}</span>
				<strong class="number">{beat}</strong>
			{:else if flash}
				<span class="mark"><Icon name={flash === 'got' ? 'check' : 'close'} /></span>
				<strong>{flash === 'got' ? t('word-games.gotIt') : t('word-games.passWord')}</strong>
			{:else}
				<strong data-testid="{rules.id}-word">{word}</strong>
			{/if}
		</div>
		<div class="halves" class:off={!playing || flash}>
			{@render half(false)}
			{@render half(true)}
		</div>
	</div>
</dialog>

<style>
	.face {
		width: 100vw;
		max-width: none;
		height: 100dvh;
		max-height: none;
		margin: 0;
		padding: 0;
		border: 0;
		overflow: hidden;
		overscroll-behavior: none;
		touch-action: manipulation;
		user-select: none;
		background: var(--token-face);
		color: var(--on-token);
	}
	.face[data-flash='got'] {
		background: var(--good-deep);
		color: var(--on-good);
	}
	.face[data-flash='pass'] {
		background: var(--surface-raised);
		color: var(--on-surface);
	}
	:global(html:has(dialog.face[open])) {
		overflow: hidden;
	}
	.long {
		container-type: size;
		box-sizing: border-box;
		display: grid;
		grid-template-rows: auto 1fr auto;
		width: 100vw;
		height: 100dvh;
		padding-inline: env(safe-area-inset-left) env(safe-area-inset-right);
	}
	/* Along the long side of a phone the browser keeps upright. */
	@media (orientation: portrait) {
		.long {
			position: absolute;
			top: 50%;
			left: 50%;
			width: 100dvh;
			height: 100vw;
			padding-inline: max(env(safe-area-inset-top), env(safe-area-inset-bottom));
			transform: translate(-50%, -50%) rotate(var(--turned));
		}
	}
	.top {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		padding: var(--space-2) var(--space-3);
		font-size: 1.4rem;
		font-variant-numeric: tabular-nums;
	}
	.count {
		display: flex;
		align-items: center;
		justify-content: end;
		gap: var(--space-1);
	}
	button {
		min-height: var(--tap-target);
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	.leave {
		padding-inline: var(--space-4);
		font-size: 1rem;
	}
	.middle {
		min-height: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		padding-inline: var(--space-3);
		text-align: center;
	}
	.middle strong {
		font-size: min(27cqh, calc(150cqw / var(--letters)));
		line-height: 1.05;
		text-wrap: balance;
	}
	.middle strong.number {
		font-size: 40cqh;
	}
	.small {
		font-size: 1.5rem;
	}
	.mark {
		--icon-size: 18cqh;
		display: grid;
	}
	.halves {
		display: grid;
		grid-template-columns: 1fr 1fr;
		height: max(17cqh, var(--tap-target));
		border-top: 1px solid currentcolor; /* px-ok: hairline */
	}
	.halves button {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		font-size: 1.2rem;
	}
	.halves button + button {
		border-left: 1px solid currentcolor; /* px-ok: hairline */
	}
	.halves.off {
		visibility: hidden;
	}
</style>
