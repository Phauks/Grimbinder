<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * What a download gives, drawn (Trevor, 2026-12-26: "the real tangible benefits maybe with
	 * visuals"): the game in a window apart from the browser's tabs, on a phone with a
	 * notification, or a host's computer carrying everyone's call.
	 */
	let { kind }: { kind: 'window' | 'phone' | 'phone-news' | 'call' } = $props();

	const ring = (count: number, x: number, y: number, r: number) =>
		Array.from({ length: count }, (_, i) => {
			const turn = (i / count) * 2 * Math.PI - Math.PI / 2;
			return { x: x + r * Math.cos(turn), y: y + r * Math.sin(turn), odd: i % 4 === 1 };
		});
	const PLAYERS = [
		{ x: 42, y: 44 },
		{ x: 42, y: 126 },
		{ x: 278, y: 44 },
		{ x: 278, y: 126 }
	];
</script>

{#snippet seats(count: number, x: number, y: number, r: number, size: number)}
	{#each ring(count, x, y, r) as seat, i (i)}
		<circle class={seat.odd ? 'evil' : 'good'} cx={seat.x} cy={seat.y} r={size} />
	{/each}
{/snippet}

{#snippet moons(x: number, y: number, r: number)}
	<circle class="gold" cx={x} cy={y} {r} />
	<circle class="gold" cx={x + 2.6 * r} cy={y} {r} />
{/snippet}

<svg viewBox="0 0 320 170" aria-hidden="true">
	{#if kind === 'window'}
		<g class="far">
			<rect class="box" x="12" y="14" width="190" height="122" rx="8" />
			<path class="line" d="M12 38h190M58 14v24M104 14v24M150 14v24" />
		</g>
		<rect class="box near" x="92" y="34" width="216" height="126" rx="8" />
		<path class="line" d="M92 54h216" />
		{@render moons(106, 44, 4)}
		<path class="line" d="m288 40 8 8m0-8-8 8" />
		{@render seats(10, 200, 108, 38, 8)}
	{:else if kind !== 'call'}
		<rect class="box near" x="98" y="8" width="124" height="190" rx="18" />
		<path class="line" d="M146 20h28" />
		{@render seats(10, 160, 116, 40, 8)}
		{#if kind === 'phone-news'}
			<rect class="box note" x="70" y="32" width="180" height="42" rx="10" />
			{@render moons(88, 53, 6)}
			<path class="bar" d="M122 46h84" />
			<path class="bar dim" d="M122 60h108" />
		{/if}
	{:else}
		{#each PLAYERS as { x, y } (`${x} ${y}`)}
			<path class="wire" d="M{x} {y}L160 80" />
		{/each}
		{#each PLAYERS as { x, y } (`${x} ${y}`)}
			<g transform="translate({x} {y})">
				<rect class="box near" x="-34" y="-25" width="68" height="50" rx="8" />
				<circle class="person" cy="-5" r="8" />
				<path class="person" d="M-15 19a15 12 0 0 1 30 0z" />
			</g>
		{/each}
		<rect class="box near lit" x="106" y="36" width="108" height="76" rx="8" />
		<path class="lit box near" d="M90 118h140l-8 12H98z" />
		<text x="160" y="85">{t('downloads.hd')}</text>
	{/if}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		max-height: calc(21 * var(--u));
	}
	.box {
		fill: var(--surface);
		stroke: var(--on-surface-muted);
		stroke-width: 1.5;
	}
	.near,
	.note {
		stroke: var(--heading);
	}
	.note {
		fill: var(--surface-raised);
	}
	.far {
		opacity: 0.45;
	}
	.lit {
		stroke-width: 3;
	}
	.line,
	.wire {
		fill: none;
		stroke: var(--on-surface-muted);
		stroke-width: 1.5;
	}
	.wire {
		stroke: var(--heading);
		stroke-width: 2;
		stroke-dasharray: 4 5;
	}
	.good {
		fill: var(--good);
	}
	.evil {
		fill: var(--evil);
	}
	.gold {
		fill: var(--heading);
	}
	.person {
		fill: var(--on-surface-muted);
	}
	.bar {
		stroke: var(--on-surface);
		stroke-width: 5;
		stroke-linecap: round;
	}
	.dim {
		opacity: 0.4;
	}
	text {
		fill: var(--heading);
		font: 700 34px var(--font-heading); /* px-ok: in the picture's own units */
		text-anchor: middle;
	}
</style>
