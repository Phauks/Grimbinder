<script lang="ts">
	import { SCREEN_LOOK } from '#lib/core/open-table/piece-colours.ts';
	import { valueOfPress, type ScreenPart } from '#lib/core/open-table/screens.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { tableRoomOf } from '../piece-look.ts';
	import { fitBox } from './fit-box.ts';
	import { dressStyle, placeStyle, wordsStyle } from './part-look.ts';
	import Self from './ScreenPartView.svelte';

	/** A part of a game's own screen, with all in it. */
	interface Props {
		part: ScreenPart;
		/** The row, the column or the grid it is in, which says where it goes. */
		laid?: ScreenPart;
		/**
		 * Presses a part, or sets it to a value; one to write in has none yet. Without this it is
		 * only a picture of the screen.
		 */
		onpress?: (part: number, value: string | undefined) => void;
		offline?: boolean;
		/** The one part of a picture of the screen that can still be pressed, and what that sends. */
		lone?: { part: number; press: string };
	}
	let { part, laid, onpress, offline = false, lone }: Props = $props();
	/** How big a toggle's box is where its maker didn't say. */
	const TICK = 20;
	const room = tableRoomOf();
	const live = $derived(!!onpress && !!part.press);
	const control = $derived(live && part.kind !== 'slider' && part.kind !== 'choice');
	const disabled = $derived(offline || !!part.off);
	const at = $derived(part.options?.[part.value ?? 0]);
	/** How far along a slider or a bar is. */
	const share = $derived.by(() => {
		const { value = 0, least = 0, most = 1 } = part;
		return Math.min(Math.max((value - least) / (most - least || 1), 0), 1);
	});
</script>

<svelte:element
	this={control ? 'button' : 'span'}
	type={control ? 'button' : undefined}
	role={control ? (part.kind === 'toggle' ? 'switch' : 'button') : undefined}
	class="part"
	class:laid={!!laid}
	class:scroll-x={onpress && part.scroll === 'x'}
	class:scroll-y={onpress && part.scroll === 'y'}
	class:shows={part.ground || part.picture || part.words || part.press}
	data-kind={part.kind}
	data-script={lone?.part === part.id ? lone.press : undefined}
	aria-pressed={control && part.kind === 'button' && part.on ? true : undefined}
	aria-checked={control && part.kind === 'toggle' ? !!part.on : undefined}
	aria-label={control && !part.words ? (part.tip ?? part.hint) : undefined}
	disabled={control ? disabled : undefined}
	title={part.tip}
	style="{placeStyle(part, laid)}; {dressStyle(part, room() ?? '')}"
	onclick={control ? () => onpress?.(part.id, valueOfPress(part)) : undefined}
	data-testid={control ? 'open-table-screen-control' : undefined}
	{@attach onpress && part.scroll === 'y' && moreGlow}
>
	{#if part.kind === 'slider'}
		{#if live}<input
				type="range"
				aria-label={part.tip}
				min={part.least}
				max={part.most}
				step={part.steps ? 1 : 'any'}
				value={part.value}
				{disabled}
				onchange={(event) => onpress?.(part.id, event.currentTarget.value)}
			/>{:else}<span class="track" style:--share="{share * 100}%"></span>{/if}
	{/if}
	{#if part.kind === 'choice'}
		{#if live}<select
				aria-label={part.tip}
				style={wordsStyle(part)}
				value={String(part.value ?? 0)}
				{disabled}
				onchange={(event) => onpress?.(part.id, event.currentTarget.value)}
				>{#each part.options ?? [] as option, index (index)}<option
						value={String(index)}
						style:background={SCREEN_LOOK.box}
						style:color={SCREEN_LOOK.tick}>{option}</option
					>{/each}</select
			>{:else}<span class="words chosen" style={wordsStyle(part)}>{at}</span>{/if}
		<span class="arrow" style={wordsStyle(part)}><Icon name="forward" /></span>
	{:else if part.kind === 'input' && !part.words}<span class="words hint" style={wordsStyle(part)}
			>{part.hint}</span
		>
	{:else if part.kind === 'bar'}<span
			class="full"
			style:width="{share * 100}%"
			style:background={part.fill}
		></span>{/if}
	{#if part.words || part.kind === 'toggle'}<span
			class="words"
			style={wordsStyle(part)}
			{@attach fitBox(!!part.fit, part.words, part.size)}
			>{#if part.kind === 'toggle'}<span class="grip"
					><span
						class="tick"
						style:--box="calc({part.tick ?? TICK} * var(--p))"
						style:background={SCREEN_LOOK.box}
						style:color={SCREEN_LOOK.tick}
						>{#if part.on}<Icon name="check" />{/if}</span
					>{part.words}</span
				>{:else}{part.words}{/if}</span
		>{/if}
	{#each part.parts ?? [] as inside (inside.id)}
		<Self part={inside} laid={part.flow ? part : undefined} {onpress} {offline} {lone} />
	{/each}
</svelte:element>

<style>
	.part {
		position: absolute;
		box-sizing: border-box;
		display: block;
		min-width: 0;
		min-height: 0;
		margin: 0;
		padding: 0;
		border: 0;
		background: none center / 100% 100% no-repeat;
		font: inherit;
		color: inherit;
		/* What only holds others lets a press through to what is under it. */
		pointer-events: none;
	}
	.laid {
		position: relative;
	}
	/* In a row or a column its words say how much room it needs. */
	.laid > .words {
		position: relative;
		width: 100%;
		height: 100%;
	}
	.scroll-x,
	.scroll-y {
		overflow: hidden auto;
		overscroll-behavior: contain;
		pointer-events: auto;
	}
	.scroll-x {
		overflow: auto hidden;
	}
	.shows {
		pointer-events: auto;
	}
	.part[data-kind='button'] {
		border-radius: calc(6 * var(--p));
	}
	button.part,
	[data-script] {
		cursor: pointer;
	}
	button.part:disabled {
		cursor: default;
		opacity: 0.5;
	}
	/* A toggle is its box and its words, however large the room it is given. */
	.part[data-kind='toggle'] {
		pointer-events: none;
	}
	.grip {
		position: relative;
		display: flex;
		align-items: center;
		gap: calc(8 * var(--p));
		pointer-events: auto;
	}
	/* A small one can be pressed a little way round it. */
	button.part:not([data-kind='toggle'])::after,
	button .grip::after {
		content: '';
		position: absolute;
		top: 50%;
		left: 50%;
		width: max(100%, var(--reach, 0rem));
		height: max(100%, var(--reach, 0rem));
		translate: -50% -50%;
	}
	.words {
		position: absolute;
		inset: 0;
		display: flex;
		overflow: hidden;
		font-size: calc(var(--size) * var(--fit, 1));
		line-height: 1.15;
		white-space: pre-wrap;
		pointer-events: none;
	}
	.hint {
		opacity: 0.5;
	}
	.part[data-kind='input'] > .words {
		padding-inline: calc(8 * var(--p));
	}
	select,
	.chosen {
		padding-inline: calc(8 * var(--p)) calc(1.5 * var(--size));
	}
	select {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		min-height: 0;
		border: 0;
		background: none;
		font-family: inherit;
		font-size: var(--size);
		appearance: none;
		pointer-events: auto;
		cursor: pointer;
	}
	.arrow {
		position: absolute;
		inset-block: 0;
		right: calc(4 * var(--p));
		display: flex;
		font-size: var(--size);
		--icon-size: 1.25em;
		pointer-events: none;
	}
	.arrow > :global(*) {
		rotate: 90deg;
	}
	.full {
		position: absolute;
		inset-block: 0;
		left: 0;
		background: var(--accent);
	}
	.tick {
		flex: none;
		display: grid;
		place-items: center;
		width: var(--box);
		height: var(--box);
		border-radius: 20%;
		--icon-size: calc(0.8 * var(--box));
	}
	input,
	.track {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
	}
	input {
		accent-color: var(--accent);
		pointer-events: auto;
	}
	.track::before {
		content: '';
		position: absolute;
		inset: 40% 0;
		border-radius: calc(6 * var(--p));
		background: linear-gradient(to right, var(--accent) var(--share), var(--border) var(--share));
	}
</style>
