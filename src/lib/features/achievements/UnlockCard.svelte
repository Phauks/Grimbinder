<script lang="ts">
	import '#lib/ui/tokens/unlock.css';
	import type { UnlockMotion } from '#lib/core/achievements/unlock-motions.ts';
	import type { Character } from '#lib/core/data/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import AchievementMedallion from './AchievementMedallion.svelte';

	/**
	 * The card an unlocked achievement arrives on, with one of six animations (Trevor,
	 * 2026-12-24: "Create animation set for unlocking achievements"). Pressing it puts it away.
	 * With Animations off it is simply there. Everything in it is sized in its own em, so the
	 * whole of it scales with the text size.
	 */
	interface Props {
		motion: UnlockMotion;
		name: string;
		how: string;
		character?: Character;
		/** Under the rest, when there are more than are shown. */
		more?: string;
		/** On its way out. */
		leaving?: boolean;
		onclose: () => void;
	}

	let { motion, name, how, character, more, leaving = false, onclose }: Props = $props();

	const PUFFS = [0, 1, 2, 3, 4];
	/** Three bursts of sparks round the medallion: where, when and how wide. */
	const BURSTS = [
		{ x: 0, y: -3.4, at: 0.2, reach: 9 },
		{ x: -7, y: -5, at: 0.65, reach: 6 },
		{ x: 7.5, y: -4, at: 0.95, reach: 6.5 }
	];
	const RAYS = 18;
	const sparks = BURSTS.flatMap(({ x, y, at, reach }, burst) =>
		Array.from({ length: RAYS }, (_, i) => ({
			key: `${burst}-${i}`,
			style: `--x:${x};--y:${y};--at:${at}s;--turn:${(i * 360) / RAYS}deg;--reach:${i % 2 ? reach : reach * 0.72};--paint:var(--unlock-spark-${((i + burst) % 3) + 1})`
		}))
	);
</script>

<button
	type="button"
	class="card {motion}"
	class:leaving
	data-testid="unlock-card"
	data-motion={motion}
	onclick={onclose}
>
	{#if motion === 'dealt'}<span class="back prop"></span>{/if}
	<span class="medal">
		<span class="disc"><AchievementMedallion {character} /></span>
		{#if motion === 'eclipse'}<span class="sky prop"><span class="moon"></span></span>{/if}
		{#if motion === 'brand'}
			<span class="iron prop"></span>
			{#each PUFFS as puff (puff)}
				<span class="puff prop" style="--n:{puff};--drift:{(puff - 2) * 1.1}em"></span>
			{/each}
		{/if}
	</span>
	<span class="words">
		<span class="small">{t('achievements.unlocked')}</span>
		<span class="name">{name}</span>
		<span class="how">{how}</span>
		{#if more}<span class="small">{more}</span>{/if}
	</span>
	{#if motion === 'doors'}
		<span class="leaf left prop"></span><span class="leaf right prop"></span>
	{/if}
	{#if motion === 'sparks'}
		{#each sparks as { key, style } (key)}<span class="spark prop" {style}></span>{/each}
	{/if}
</button>

<style>
	.card {
		/* When its words come, once the medallion has. */
		--words-at: 1.2s;
		/* In rem: the medallion sets its own text size from it. */
		--medallion-size: 6.6rem;
		--icon-size: 3.4rem;
		position: relative;
		display: grid;
		box-sizing: border-box;
		inline-size: min(21em, 100%);
		min-block-size: 16.6em;
		justify-items: center;
		align-content: center;
		padding: 1.2em;
		border: var(--control-border);
		border-color: var(--heading);
		border-radius: var(--card-radius);
		background: var(--surface-raised);
		box-shadow: var(--shadow);
		color: var(--on-surface);
		font: inherit;
		text-align: center;
		transform-style: preserve-3d;
		cursor: pointer;
		animation: arrive 0.35s ease-out both;
	}
	.card.leaving {
		animation: leave 0.4s ease-in forwards;
	}
	.medal {
		position: relative;
		margin-block-end: 0.9em;
	}
	.disc {
		position: relative;
		display: block;
		border-radius: 50%;
	}
	/* The disc's own ring and face come from the medallion. */
	.words {
		display: grid;
	}
	.small {
		color: var(--on-surface-muted);
		font-size: 0.95em;
	}
	.name {
		color: var(--heading);
		font-size: 1.65em;
		font-weight: 700;
		line-height: calc(1.2 * var(--line-spacing));
	}
	.how {
		text-wrap: balance;
	}
	.words > * {
		animation: words 0.4s calc(var(--words-at) + var(--line) * 0.12s) ease-out both;
	}
	.words {
		--line: 0;
	}
	.words > :nth-child(2) {
		--line: 1;
	}
	.words > :nth-child(3) {
		--line: 2;
	}
	.words > :nth-child(4) {
		--line: 3;
	}
	@keyframes arrive {
		from {
			opacity: 0;
			transform: translateY(1.2em) scale(0.96);
		}
	}
	@keyframes leave {
		to {
			opacity: 0;
			transform: translateY(-0.8em) scale(0.97);
		}
	}
	@keyframes words {
		from {
			opacity: 0;
			transform: translateY(0.5em);
		}
	}
	@keyframes gone {
		to {
			opacity: 0;
		}
	}

	/* Coin toss: up, spinning, down with a bounce, then a glint across it. */
	.coin {
		--words-at: 1.35s;
	}
	.coin .medal {
		animation: toss 1.35s both;
		perspective: 40em;
	}
	.coin .disc {
		overflow: hidden;
		animation: spin 1.05s linear both;
	}
	.coin .disc::after {
		content: '';
		position: absolute;
		inset: 0 auto 0 0;
		inline-size: 45%;
		background: linear-gradient(90deg, transparent, var(--unlock-glint), transparent);
		transform: translateX(-160%);
		animation: glint 0.7s 1.5s ease-in-out both;
	}
	@keyframes toss {
		0% {
			opacity: 0;
			transform: translateY(5em) scale(0.5);
			animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1);
		}
		12% {
			opacity: 1;
		}
		45% {
			transform: translateY(-6.5em) scale(1.12);
			animation-timing-function: cubic-bezier(0.6, 0, 0.8, 0.4);
		}
		78%,
		93%,
		100% {
			transform: none;
		}
		86% {
			transform: translateY(-0.9em);
		}
		96% {
			transform: translateY(-0.25em);
		}
	}
	@keyframes spin {
		from {
			transform: rotateX(0deg);
		}
		to {
			transform: rotateX(1800deg);
		}
	}
	@keyframes glint {
		from {
			transform: translateX(-160%) skewX(-20deg);
		}
		to {
			transform: translateX(260%) skewX(-20deg);
		}
	}

	/* Saloon doors: they give, burst open on the medallion, and rock to a stop. */
	.doors {
		--words-at: 1.05s;
	}
	.leaf {
		position: absolute;
		inset-block: -0.1em;
		inline-size: 50.5%;
		border: 0.55em solid var(--unlock-wood-frame);
		background:
			repeating-linear-gradient(180deg, transparent 0 0.95em, var(--unlock-slat) 0.95em 1.1em),
			linear-gradient(
				90deg,
				var(--unlock-wood-side),
				var(--unlock-wood) 45%,
				var(--unlock-wood-side)
			);
		box-shadow: 0 0.3em 1em var(--unlock-shadow);
		animation:
			swing 2.3s ease-in-out both,
			gone 0.3s 2.1s both;
	}
	.leaf::after {
		content: '';
		position: absolute;
		inset-block-start: 45%;
		inline-size: 0.9em;
		block-size: 0.9em;
		border-radius: 50%;
		background: var(--unlock-spark-1);
	}
	.leaf.left {
		--way: -1;
		left: -0.3em;
		border-radius: 0.9em 2.6em 0.9em 0.9em;
		transform-origin: left;
	}
	.leaf.left::after {
		right: 0.2em;
	}
	.leaf.right {
		--way: 1;
		right: -0.3em;
		border-radius: 2.6em 0.9em 0.9em 0.9em;
		transform-origin: right;
	}
	.leaf.right::after {
		left: 0.2em;
	}
	.doors .medal {
		animation: behind 0.9s 0.55s ease-out both;
	}
	@keyframes swing {
		0%,
		14% {
			transform: rotateY(0deg);
		}
		20% {
			transform: rotateY(calc(var(--way) * -7deg));
		}
		48% {
			transform: rotateY(calc(var(--way) * 112deg));
		}
		62% {
			transform: rotateY(calc(var(--way) * 78deg));
		}
		76% {
			transform: rotateY(calc(var(--way) * 98deg));
		}
		88%,
		100% {
			transform: rotateY(calc(var(--way) * 90deg));
		}
	}
	@keyframes behind {
		from {
			filter: brightness(0.3);
			transform: scale(0.7);
		}
	}

	/* Eclipse: a dark moon slides off it and the light spreads, as the logo's moons do. */
	.eclipse {
		--words-at: 1.5s;
	}
	.sky {
		position: absolute;
		inset: -0.12em;
		border-radius: 50%;
		overflow: hidden;
	}
	.moon {
		position: absolute;
		inset: 0;
		border-radius: 50%;
		background: var(--unlock-moon);
		box-shadow: inset 0.3em 0.2em 1em var(--unlock-moon-edge);
		animation: pass 1.7s 0.2s cubic-bezier(0.5, 0, 0.4, 1) both;
	}
	.eclipse .disc {
		animation:
			corona 2.2s 0.2s ease-out both,
			dim 1.4s 0.3s both;
	}
	@keyframes pass {
		0%,
		12% {
			transform: none;
		}
		80% {
			transform: translateX(112%);
		}
		100% {
			opacity: 0;
			transform: translateX(125%);
		}
	}
	@keyframes corona {
		0% {
			box-shadow: 0 0 0.2em 0.05em var(--unlock-corona-0);
		}
		30% {
			box-shadow: 0 0 1.2em 0.2em var(--unlock-corona-1);
		}
		75% {
			box-shadow: 0 0 3.6em 1.3em var(--unlock-corona-2);
		}
		100% {
			box-shadow: 0 0 1.8em 0.3em var(--unlock-corona-3);
		}
	}
	@keyframes dim {
		from {
			filter: brightness(0.35);
		}
	}

	/* Dealt card: thrown in face down, then turned over. Opacity would flatten the turn, so the
	   back hides by visibility half way. */
	.dealt {
		--words-at: 1.4s;
		animation: deal 1.6s both;
	}
	.back {
		position: absolute;
		z-index: var(--z-above);
		inset: 0;
		border: 0.5em solid var(--on-surface);
		border-radius: inherit;
		background: repeating-linear-gradient(
			45deg,
			var(--unlock-card-back) 0 0.55em,
			var(--unlock-card-back-2) 0.55em 1.1em
		);
		animation: turned 1.6s step-end both;
	}
	.back::after {
		content: '';
		position: absolute;
		inset: 1em;
		border: 0.12em solid var(--unlock-spark-1);
		border-radius: 0.5em;
	}
	@keyframes deal {
		0% {
			opacity: 0;
			transform: translate(9em, 16em) rotateZ(38deg) scale(0.7);
			animation-timing-function: cubic-bezier(0.2, 0.7, 0.3, 1);
		}
		8% {
			opacity: 1;
		}
		44%,
		54% {
			transform: none;
			animation-timing-function: ease-in;
		}
		70% {
			transform: perspective(60em) rotateY(90deg);
			animation-timing-function: step-end;
		}
		70.1% {
			transform: perspective(60em) rotateY(-90deg);
			animation-timing-function: ease-out;
		}
		100% {
			transform: none;
		}
	}
	@keyframes turned {
		0% {
			visibility: visible;
		}
		70.1%,
		100% {
			visibility: hidden;
		}
	}

	/* Branding iron: it presses down, and the ring cools from orange to gold as it smokes. */
	.brand {
		--words-at: 1.3s;
	}
	.brand .medal {
		animation: shake 0.22s 0.6s both;
	}
	.brand .disc {
		animation: sear 1.6s 0.6s ease-out both;
	}
	.iron {
		position: absolute;
		inset: -0.1em;
		border: 0.75em solid var(--unlock-ember);
		border-radius: 50%;
		box-shadow:
			0 0 1.6em 0.2em var(--unlock-flame),
			inset 0 0 1em var(--unlock-flame);
		animation: press 1.25s ease-in both;
	}
	.iron::after {
		content: '';
		position: absolute;
		inset-block-end: 98%;
		left: calc(50% - 0.35em);
		inline-size: 0.7em;
		block-size: 9em;
		border-radius: 0.3em;
		background: linear-gradient(
			0deg,
			var(--unlock-ember),
			var(--unlock-iron) 25%,
			var(--unlock-iron-end)
		);
	}
	.puff {
		position: absolute;
		inset-block-start: 20%;
		left: 50%;
		inline-size: 2.6em;
		block-size: 2.6em;
		border-radius: 50%;
		background: radial-gradient(var(--unlock-smoke), transparent 70%);
		animation: smoke 1.5s calc(0.62s + var(--n) * 0.12s) ease-out both;
	}
	@keyframes press {
		0% {
			opacity: 0;
			transform: translateY(-7em) scale(1.5);
		}
		30% {
			opacity: 1;
		}
		48%,
		66% {
			opacity: 1;
			transform: none;
		}
		100% {
			opacity: 0;
			transform: translateY(-5em) scale(1.4);
		}
	}
	@keyframes sear {
		0% {
			opacity: 0;
			box-shadow: 0 0 2.6em 1em var(--unlock-ember);
		}
		8% {
			opacity: 1;
		}
		35% {
			box-shadow: 0 0 2em 0.6em var(--unlock-flame);
		}
	}
	@keyframes shake {
		25% {
			transform: translate(0.15em, 0.25em);
		}
		50% {
			transform: translate(-0.15em, 0.1em);
		}
		75% {
			transform: translate(0.1em, -0.1em);
		}
	}
	@keyframes smoke {
		0% {
			opacity: 0;
			transform: translate(-50%, 0) scale(0.5);
		}
		25% {
			opacity: 0.85;
		}
		100% {
			opacity: 0;
			transform: translate(calc(-50% + var(--drift)), -7em) scale(2);
		}
	}

	/* Fireworks: it pops up, with three bursts of sparks round it. */
	.sparks {
		--words-at: 0.7s;
	}
	.sparks .disc {
		animation: pop 0.6s 0.15s ease-out both;
	}
	.spark {
		position: absolute;
		inset-block-start: calc(50% + var(--y) * 1em);
		left: calc(50% + var(--x) * 1em);
		inline-size: 0.28em;
		block-size: 1.1em;
		margin: -0.55em -0.14em; /* overlap-ok: centres the spark on its burst */
		border-radius: 1em;
		background: var(--paint);
		box-shadow: 0 0 0.6em var(--paint);
		pointer-events: none;
		animation: fly 0.95s var(--at) cubic-bezier(0.1, 0.7, 0.3, 1) both;
	}
	@keyframes pop {
		0% {
			transform: scale(0);
		}
		55% {
			transform: scale(1.22);
		}
		75% {
			transform: scale(0.94);
		}
		100% {
			transform: none;
		}
	}
	@keyframes fly {
		0% {
			opacity: 0;
			transform: rotate(var(--turn)) translateY(0) scaleY(0.4);
		}
		10%,
		60% {
			opacity: 1;
		}
		100% {
			opacity: 0;
			transform: rotate(var(--turn)) translateY(calc(var(--reach) * -1em)) scaleY(1);
		}
	}

	:global(:root[data-motion-off]) .card,
	:global(:root[data-motion-off]) .card *,
	:global(:root[data-motion-off]) .card *::after {
		animation: none;
	}
	:global(:root[data-motion-off]) .prop {
		display: none;
	}
	:global(:root[data-motion-off]) .coin .disc::after {
		content: none;
	}
</style>
