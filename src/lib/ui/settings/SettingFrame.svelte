<script lang="ts">
	import type { Snippet } from 'svelte';
	import {
		FACE_RADIUS,
		FRAME_FORMS,
		FRAME_MOTIONS,
		frameById,
		frameChoices,
		LAUREL_COLOUR_NAMES,
		LAUREL_COLOURS,
		restyleFrame,
		type FrameId,
		type LaurelColour,
		motionId,
		type LaurelFile,
		type MotionFile,
		type MotionId,
		STILL
	} from '#lib/core/frames/index.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import FrameDrawing from '#lib/ui/seating/FrameDrawing.svelte';

	/**
	 * A player's laurel (L4, A1): its form, then its colour and its motion, each a folding group
	 * of tiles showing every choice at once (Trevor, 2026-11-15, Profile option E "make it
	 * expandable"). Each group starts closed with its pick at the end of its header. A form tile
	 * draws the player's own face in that form, in the colour and motion picked; a colour shows
	 * as a plain dot, not the laurel drawn in it, which was hard to see (Trevor, 2026-10-28).
	 * Every fixed frame is a form too (2026-10-27) and any form takes any colour (2026-10-28).
	 * Colour and motion are there for None too, their tiles disabled, so nothing moves.
	 * Laurels are the player's own from the Library (Trevor, 2026-12-18: laurels moved to the
	 * Workshop), after the app's forms, with Find in Workshop last. Regrow draws each
	 * tile's laurel in once, not again every few seconds (Trevor, 2026-12-16).
	 */
	interface Props {
		label: string;
		colourLabel: string;
		motionLabel: string;
		value: FrameId;
		defaultValue: FrameId;
		onChange: (value: FrameId) => void;
		/** What sits inside each tile's frame: the player's own avatar. */
		face: Snippet;
		/** The laurels in the player's Library. */
		laurels?: readonly LaurelFile[];
		/** The laurel motions in the player's Library, after the app's own (Trevor, 2026-12-24). */
		motions?: readonly MotionFile[];
		/** Find in Workshop, a last tile after the forms and after the motions, with its words. */
		find?: { label: string; onclick: (kind: 'laurel' | 'laurel-motion') => void };
		/** One laurel's own page: its colour and motion only, open, without the forms. */
		only?: boolean;
		testid?: string;
	}

	let {
		label,
		colourLabel,
		motionLabel,
		value,
		defaultValue,
		onChange,
		face,
		laurels = [],
		motions = [],
		find,
		only = false,
		testid
	}: Props = $props();

	const current = $derived(frameById(value) ?? frameById(defaultValue));
	const styled = $derived(current?.form !== undefined);
	// The colour the form was drawn in before it took any; None shows the laurels' gold.
	const ownColour = $derived<LaurelColour>(
		FRAME_FORMS.find((form) => form.id === current?.form)?.colour ?? 'gold'
	);
	const colour = $derived(current?.colour ?? ownColour);
	const motion = $derived(current?.motion ?? STILL);
	/** The app's motions, then the Library's; one that is the same as another shows once. */
	const offered = $derived([
		...FRAME_MOTIONS,
		...motions
			.map((file) => ({ id: motionId(file.motion), name: file.name }))
			.filter(
				({ id }, i, all) =>
					!FRAME_MOTIONS.some((own) => own.id === id) && all.findIndex((m) => m.id === id) === i
			)
	]);
	// Every form in the picked colour and motion, so a new form keeps both.
	const forms = $derived(frameChoices(current?.colour, motion, laurels));
	const colours = Object.keys(LAUREL_COLOURS) as LaurelColour[];
	const restyled = (change: { colour?: LaurelColour; motion?: MotionId }) =>
		current ? restyleFrame(current, change).id : value;
</script>

{#snippet picked(text: string)}<span class="picked">{text}</span>{/snippet}

{#snippet tile(frameId: FrameId, text: string, on: boolean, disabled: boolean)}
	{@const frame = frameById(frameId)}
	<button
		type="button"
		class="tile"
		aria-pressed={on}
		{disabled}
		data-frame-id={frameId}
		onclick={() => onChange(frameId)}
	>
		<span class="swatch"
			><span class="disc">
				<span class="face">{@render face()}</span>
				{#if frame?.drawing.length}<span
						class="drawn"
						style:inset="calc((1 - {50 / (frame.faceRadius ?? FACE_RADIUS)}) * 50%)"
						><FrameDrawing {frame} once /></span
					>{/if}
			</span></span
		>
		<span class="tile-label">{text}</span>
	</button>
{/snippet}

{#snippet findTile(to: NonNullable<Props['find']>, kind: 'laurel' | 'laurel-motion')}
	<button type="button" class="tile find" onclick={() => to.onclick(kind)}>
		<span class="swatch"><span class="dot find-dot"><Icon name="search" /></span></span>
		<span class="tile-label">{to.label}</span>
	</button>
{/snippet}

<div class="frame-setting" data-testid={testid}>
	{#if !only}<Collapsible title={label} level={3} startClosed>
			{#snippet aside()}{@render picked(current?.name ?? '')}{/snippet}
			<div class="tiles" role="group" aria-label={label} data-testid={testid && `${testid}-forms`}>
				{#each forms as frame (frame.id)}{@render tile(
						frame.id,
						frame.name,
						frame.id === current?.id,
						false
					)}{/each}
				{#if find}{@render findTile(find, 'laurel')}{/if}
			</div>
		</Collapsible>{/if}
	<Collapsible title={colourLabel} level={3} startClosed={!only}>
		{#snippet aside()}{@render picked(LAUREL_COLOUR_NAMES[colour])}{/snippet}
		<div
			class="tiles colours"
			role="group"
			aria-label={colourLabel}
			data-testid={testid && `${testid}-colours`}
		>
			{#each colours as option (option)}
				<button
					type="button"
					class="tile"
					aria-pressed={styled && option === colour}
					disabled={!styled}
					onclick={() => onChange(restyled({ colour: option }))}
				>
					<span class="swatch"
						><span class="dot" style:background={LAUREL_COLOURS[option][0]}></span></span
					>
					<span class="tile-label">{LAUREL_COLOUR_NAMES[option]}</span>
				</button>
			{/each}
		</div>
	</Collapsible>
	<Collapsible title={motionLabel} level={3} startClosed={!only}>
		{#snippet aside()}{@render picked(
				offered.find((option) => option.id === motion)?.name ?? motionLabel
			)}{/snippet}
		<div
			class="tiles"
			role="group"
			aria-label={motionLabel}
			data-testid={testid && `${testid}-motions`}
		>
			{#each offered as option (option.id)}{@render tile(
					restyled({ motion: option.id }),
					option.name,
					styled && option.id === motion,
					!styled
				)}{/each}
			{#if find}{@render findTile(find, 'laurel-motion')}{/if}
		</div>
	</Collapsible>
</div>

<style>
	.frame-setting {
		display: grid;
	}
	.picked {
		color: var(--on-surface-muted);
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(calc(5.5 * var(--u)), 1fr));
		gap: var(--space-2);
		padding-block: var(--space-2) var(--space-3);
	}
	.tiles.colours {
		grid-template-columns: repeat(auto-fill, minmax(calc(4.5 * var(--u)), 1fr));
	}
	.tile {
		display: grid;
		justify-items: center;
		align-content: start;
		gap: var(--space-1);
		min-height: var(--tap-target);
		padding: var(--space-2) var(--space-1);
		border: var(--control-border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		color: inherit;
		font: inherit;
		font-size: 0.85rem;
		cursor: pointer;
	}
	.tile[aria-pressed='true'] {
		border-color: var(--accent-edge);
		background: var(--surface-selected);
	}
	.tile:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.swatch {
		position: relative;
		width: calc(3.5 * var(--u));
		height: calc(3.5 * var(--u));
	}
	/* The face as on a seat, with room round it for the widest frame. */
	.disc {
		position: absolute;
		inset: 17%;
	}
	.face {
		position: absolute;
		inset: 0;
		overflow: hidden;
		border-radius: 50%;
		background: var(--token-face);
	}
	.drawn {
		position: absolute;
	}
	/* A colour on its own, the same size as a face so the tiles line up. */
	.dot {
		position: absolute;
		inset: 20%;
		border: var(--control-border);
		border-radius: 50%;
	}
	/* Find in Workshop: a way out to more laurels, not one to pick. */
	.find {
		border-style: dashed;
	}
	.find-dot {
		display: grid;
		place-items: center;
		color: var(--on-surface-muted);
	}
	.tile-label {
		text-align: center;
		line-height: 1.2;
	}
</style>
