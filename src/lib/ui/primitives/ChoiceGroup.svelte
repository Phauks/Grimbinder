<script lang="ts" generics="T extends string">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { RadioGroup } from '@ark-ui/svelte/radio-group';
	import type { Snippet } from 'svelte';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import NoneState from './NoneState.svelte';
	import { afterAnswer } from './after-answer.ts';

	interface Option {
		value: T;
		label: string;
		/** Drawn before its label, or over it in `tiles`. */
		icon?: IconSlot;
		/** Shown but not choosable, unlike the others. */
		disabled?: boolean;
	}

	interface Props {
		label: string;
		/** Hide the label visually (it stays the accessible name). */
		hideLabel?: boolean;
		/** Id of a visible label elsewhere (e.g. a SettingRow's); then no label is rendered. */
		labelledBy?: string;
		value: T;
		options: Option[];
		/** A handler that saves or asks first returns that promise, which the choice waits for. */
		onChange: (value: T) => unknown;
		/** `value` is the room's, a moment after a pick: the choice stays as picked until it is. */
		fromRoom?: boolean;
		/**
		 * `cards` wraps large tappable cards; `row` is a compact line (icons); `joined` is one
		 * full-width pill split into its options (Official or Custom; Trevor, 2026-11-16);
		 * `tiles` is three across, each an icon over its label (Trevor, 2026-12-31);
		 * `list` is one option a line in one ruled box, the chosen one ticked, `--choice-list-height`
		 * tall (so a shorter list never moves what is under it), scrolling on its own past that
		 * (New game's scripts, Trevor 2026-12-17: "script
		 * becomes a list, because it gets previewed next to it").
		 */
		layout?: 'cards' | 'row' | 'joined' | 'tiles' | 'list';
		/** Custom content for one option; defaults to its label. */
		item?: Snippet<[Option]>;
		/**
		 * The option a rule says should be chosen (the Scarlet Woman as the new Demon): it takes a
		 * whole line in the host's `--choice-emphasis` colour, and keeps it, with a warning edge,
		 * while another option is chosen. Never locks the choice.
		 */
		emphasized?: T;
		/** Shown but not choosable (no reflow while it has no effect). */
		disabled?: boolean;
		/**
		 * A tap on the chosen option clears the choice, `onChange('')`, so the group needs no
		 * "None" option (Trevor, 2026-11-10: "just click to deselect current"). `value` is
		 * then '' while nothing is chosen.
		 */
		clearable?: boolean;
		/** What there is none of, for a list that can be empty. */
		none?: { icon: IconSlot; text: string };
		testid?: string;
	}

	let {
		label,
		hideLabel,
		labelledBy,
		value,
		options,
		onChange,
		fromRoom = false,
		layout = 'cards',
		item,
		emphasized,
		disabled = false,
		clearable = false,
		none,
		testid
	}: Props = $props();

	// Ark moves the value it was given on a pick, so one the host turns down (a sign-in or a
	// confirmation backed out of) is put back once the host has had its say.
	let arkValue = $derived(value || null);
	function picked(next: string | null) {
		const answer = next ? onChange(next as T) : undefined;
		if (!fromRoom) afterAnswer(answer, () => (arkValue = value || null));
	}
</script>

<!-- A radio group of tappable cards: one choice, every option visible at once. -->
<RadioGroup.Root
	bind:value={arkValue}
	onValueChange={(details) => picked(details.value)}
	aria-labelledby={labelledBy}
	data-layout={layout}
	data-testid={testid}
	{disabled}
>
	{#if !labelledBy}
		<RadioGroup.Label class={hideLabel ? 'visually-hidden' : undefined}>{label}</RadioGroup.Label>
	{/if}
	<div class="options" {@attach moreGlow}>
		{#if none && options.length === 0}<NoneState {...none} />{/if}
		{#each options as option (option.value)}
			<RadioGroup.Item
				value={option.value}
				disabled={disabled || option.disabled}
				onclick={clearable && !disabled && option.value === value
					? (event: MouseEvent) => {
							// Not passed on to the radio, which would choose it again.
							event.preventDefault();
							onChange('' as T);
						}
					: undefined}
				data-emphasized={option.value === emphasized
					? value === emphasized
						? 'chosen'
						: 'passed-over'
					: undefined}
			>
				<RadioGroup.ItemControl />
				<RadioGroup.ItemText>
					{#if item}{@render item(option)}{:else if option.icon}<span class="with-icon"
							><Icon name={option.icon} />{option.label}</span
						>{:else}{option.label}{/if}
				</RadioGroup.ItemText>
				{#if layout === 'list'}<span class="tick" class:shown={option.value === value}
						><Icon name="check" /></span
					>{/if}
				{#if option.value === emphasized && value !== emphasized}<span
						class="passed-over"
						role="img"
						aria-label="Warning"><Icon name="warning" /></span
					>{/if}
				<RadioGroup.ItemHiddenInput />
			</RadioGroup.Item>
		{/each}
	</div>
</RadioGroup.Root>

<style>
	.options {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(9.5 * var(--u))), 1fr));
		gap: var(--space-2);
	}
	:global([data-scope='radio-group'][data-layout='row']) .options {
		display: flex;
		flex-wrap: wrap;
	}
	:global([data-scope='radio-group'][data-part='label']) {
		display: block;
		font-family: var(--font-control);
		margin-bottom: var(--space-2);
		color: var(--on-surface-muted);
	}
	:global([data-scope='radio-group'] .visually-hidden) {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	:global([data-scope='radio-group'][data-part='item']) {
		position: relative;
		display: flex;
		align-items: center;
		min-width: var(--tap-target);
		min-height: var(--tap-target);
		padding: var(--space-2) var(--space-3);
		border: var(--card-border);
		border-radius: var(--card-radius);
		background: var(--choice-background);
		color: var(--choice-color);
		cursor: pointer;
		touch-action: manipulation;
	}
	:global([data-scope='radio-group'][data-part='item'][data-disabled]) {
		opacity: 0.5;
		cursor: default;
	}
	:global([data-scope='radio-group'][data-part='item'][data-state='checked']) {
		border-color: var(--choice-selected-border);
		background: var(--choice-selected-background);
		box-shadow: inset 0 0 0 1px var(--choice-selected-border);
	}
	/* The option a rule says should be chosen: a whole line, a thick edge and a glow. */
	:global([data-scope='radio-group'][data-part='item'][data-emphasized]) {
		grid-column: 1 / -1;
		border: calc(0.25 * var(--u)) solid var(--choice-emphasis, var(--accent));
		box-shadow: 0 0 var(--space-3) var(--choice-emphasis, var(--accent));
	}
	:global([data-scope='radio-group'][data-part='item'][data-emphasized='passed-over']) {
		border-style: dashed;
		box-shadow: none;
	}
	.passed-over {
		flex: none;
		margin-left: var(--space-2);
		color: var(--choice-emphasis, var(--accent));
		font-size: 1.25em;
	}
	:global([data-scope='radio-group'][data-part='item'][data-focus-visible]) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}
	/* The selected border carries the state; the control dot is not drawn. */
	:global([data-scope='radio-group'][data-part='item-control']) {
		display: none;
	}
	:global([data-scope='radio-group'][data-part='item-text']) {
		display: block;
		font-family: var(--font-control);
		width: 100%;
	}
	.with-icon {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	/* One pill: the options share their edges, only the outer ends are rounded. */
	:global([data-scope='radio-group'][data-layout='joined']) .options {
		display: flex;
		gap: 0;
	}
	:global([data-scope='radio-group'][data-layout='joined'] [data-part='item']) {
		flex: 1 1 0;
		min-width: 0;
		padding-inline: var(--space-1);
		justify-content: center;
		text-align: center;
		border-radius: 0;
	}
	:global(
		[data-scope='radio-group'][data-layout='joined'] [data-part='item'] + [data-part='item']
	) {
		margin-inline-start: -1px; /* px-ok: the hairline edges overlap (--card-border is 1px) */
	}
	:global([data-scope='radio-group'][data-layout='joined'] [data-part='item']:first-child) {
		border-start-start-radius: var(--radius-full);
		border-end-start-radius: var(--radius-full);
	}
	:global([data-scope='radio-group'][data-layout='joined'] [data-part='item']:last-child) {
		border-start-end-radius: var(--radius-full);
		border-end-end-radius: var(--radius-full);
	}
	:global([data-scope='radio-group'][data-layout='joined']) .with-icon {
		justify-content: center;
	}
	/* The chosen option's whole edge shows over its neighbours'. */
	:global(
		[data-scope='radio-group'][data-layout='joined'] [data-part='item'][data-state='checked']
	) {
		z-index: var(--z-above);
	}
	:global([data-scope='radio-group'][data-layout='tiles']) .options {
		grid-template-columns: repeat(3, minmax(0, 1fr));
	}
	:global([data-scope='radio-group'][data-layout='tiles'] [data-part='item']) {
		padding-inline: var(--space-1);
	}
	:global([data-scope='radio-group'][data-layout='tiles'] [data-part='item-text']) {
		font-size: 0.85rem;
		text-align: center;
		overflow-wrap: anywhere;
	}
	:global([data-scope='radio-group'][data-layout='tiles']) .with-icon {
		flex-direction: column;
		gap: var(--space-1);
	}
	:global([data-scope='radio-group'][data-layout='tiles'] [data-part='item-text'] svg) {
		font-size: 1.5rem;
	}
	/* One ruled box of lines; the chosen line is filled and ticked (state by icon). */
	:global([data-scope='radio-group'][data-layout='list']) .options {
		display: flex;
		flex-direction: column;
		gap: 0;
		height: var(--choice-list-height, auto);
		overflow-y: auto;
		overscroll-behavior: contain;
		margin-inline: var(--choice-list-reach, 0rem);
		border: var(--card-border);
		border-inline: var(--choice-list-side, var(--card-border));
		border-radius: var(--choice-list-radius, var(--card-radius));
	}
	:global([data-scope='radio-group'][data-layout='list'] [data-part='item']) {
		flex: none;
		padding-inline: var(--choice-list-inset, var(--space-3));
		border: 0;
		border-radius: 0;
		background: transparent;
	}
	:global([data-scope='radio-group'][data-layout='list'] [data-part='item'] + [data-part='item']) {
		border-top: var(--card-border);
	}
	:global([data-scope='radio-group'][data-layout='list'] [data-part='item'][data-state='checked']) {
		background: var(--choice-selected-background);
		box-shadow: none;
	}
	.tick {
		flex: none;
		display: inline-grid;
		margin-left: var(--space-2);
		color: var(--heading);
		font-size: 1.25em;
		visibility: hidden;
	}
	.tick.shown {
		visibility: visible;
	}
	:global([data-scope='radio-group'][data-layout='row'] [data-part='item']) {
		justify-content: center;
		padding: var(--space-2);
	}
</style>
