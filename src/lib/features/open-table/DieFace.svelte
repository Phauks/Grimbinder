<script lang="ts">
	import { untrack } from 'svelte';
	import { upFace, upWords, type Die } from '#lib/core/open-table/live-parts.ts';
	import { pieceInk } from '#lib/core/open-table/piece-colours.ts';
	import { roomTablePicturePath } from '#lib/core/sync/room-table.ts';
	import { animationsOn } from '#lib/ui/animations.svelte.ts';
	import { DIE_SHAPES, PIPS } from './die-shapes.ts';
	import { pictureStyle, tableRoomOf } from './piece-look.ts';

	/**
	 * A die of the open table with the side that is up, in its own colour: dots on a plain die of
	 * six sides, a number on the others, and the picture or the words its maker put there instead.
	 * Each new roll tumbles it past other sides before it stops. It is what a device shows that
	 * can't draw solid ones (DiceLayer).
	 */
	let { die, colour }: { die: Die; colour: string } = $props();
	const room = tableRoomOf();

	/** How long it tumbles, and how long each side shows on the way. */
	const TUMBLE_MS = 900;
	const PASSING_MS = 90;
	let passing = $state<number>();
	const rolls = $derived(die.rolls ?? 0);
	let before = untrack(() => rolls);
	$effect.pre(() => {
		if (rolls === before) return;
		const more = rolls > before;
		before = rolls;
		// An undo puts the old side back at once.
		if (!more || !animationsOn()) return;
		const { sides, up } = untrack(() => die);
		let side = up;
		// Never the same side twice running.
		const next = () =>
			(passing = side = (side + 1 + Math.floor(Math.random() * (sides - 1))) % sides);
		next();
		const pass = setInterval(next, PASSING_MS);
		const stop = setTimeout(() => {
			clearInterval(pass);
			passing = undefined;
		}, TUMBLE_MS);
		return () => {
			clearInterval(pass);
			clearTimeout(stop);
			passing = undefined;
		};
	});

	const shown = $derived(passing === undefined ? die : { ...die, up: passing });
	const shape = $derived(DIE_SHAPES[die.sides]);
	const picture = $derived(upFace(shown).picture);
	const words = $derived(upWords(shown));
	const dots = $derived(die.sides === 6 && !die.faces ? PIPS[shown.up] : undefined);
	/** As big as fits across the side, so a word is smaller than a number. */
	const size = $derived(Math.min(shape.size, shape.across / (Math.max(words.length, 1) * 0.62)));
	/** A 6 and a 9 look the same upside down. */
	const marked = $derived(die.sides > 8 && /^[69]$/.test(words));
</script>

<span class="die" data-rolling={passing !== undefined || undefined} style:--roll="{TUMBLE_MS}ms">
	<svg viewBox="0 0 100 100" style:color={pieceInk(colour)} aria-hidden="true">
		<path d={shape.outline} fill={colour} class="body" />
		<path d={shape.edges} class="edges" />
		{#if dots}
			{#each dots as [x, y] (`${x} ${y}`)}<circle cx={x} cy={y} r="9" fill="currentColor" />{/each}
		{:else if !picture}
			<text
				x="50"
				y={shape.middle}
				font-size={size}
				text-decoration={marked ? 'underline' : undefined}
				text-anchor="middle"
				dominant-baseline="central"
				fill="currentColor">{words}</text
			>
		{/if}
	</svg>
	{#if picture}<span
			class="picture"
			data-round={die.sides === 2 || undefined}
			style={pictureStyle(picture, roomTablePicturePath(room() ?? '', picture.file))}
		></span>{/if}
</span>

<style>
	.die {
		position: relative;
		display: block;
		width: 100%;
		height: 100%;
		filter: drop-shadow(
			0 calc(var(--piece-width) * 0.03) calc(var(--piece-width) * 0.04) var(--shadow)
		);
	}
	svg {
		display: block;
		width: 100%;
		height: 100%;
		font-weight: 700;
	}
	.body {
		stroke: var(--piece-edge);
		stroke-width: 2;
		stroke-linejoin: round;
	}
	.edges {
		fill: none;
		stroke: var(--piece-edge-inside);
		stroke-width: 1.5;
		stroke-linejoin: round;
	}
	.picture {
		position: absolute;
		inset: 7%;
		border-radius: 14%;
	}
	.picture[data-round] {
		border-radius: 50%;
	}
	.die[data-rolling] {
		animation: tumble var(--roll) var(--ease-out);
	}
	:root[data-motion-off] .die {
		animation: none;
	}
	@keyframes tumble {
		0% {
			rotate: 0deg;
			translate: 0 0;
		}
		25% {
			rotate: 200deg;
			translate: 18% -38%;
		}
		50% {
			rotate: 420deg;
			translate: -12% 0;
		}
		70% {
			rotate: 590deg;
			translate: 6% -12%;
		}
		100% {
			rotate: 720deg;
			translate: 0 0;
		}
	}
</style>
