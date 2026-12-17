<script lang="ts" generics="T extends string">
	import type { Snippet } from 'svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import BesidePane from './BesidePane.svelte';
	import type { BesidePlacement } from './beside.ts';

	/**
	 * A game's screen: its board, and a pane of what goes with it (the day, the night, the
	 * players, the rest). Where there is room the pane is beside the board or under it
	 * (BesidePane), always shown. On a phone a bar along the bottom picks what fills the screen
	 * above it: the board, its first tab, or one of the pane's subjects over the board (Trevor,
	 * 2026-12-17, picked "B Bottom tabs" for players and Storytellers alike). The board stays laid
	 * out under the pane, so it keeps its size and scroll, and can't be reached while covered.
	 */
	interface Props {
		/** Where the pane shows beside the board; none on a phone, which gets the bar. */
		placement: BesidePlacement | undefined;
		/** The pane's name, read out for its landmark and the bar. */
		label: string;
		/** The height the screen has (a CSS length). */
		room: string;
		/** The bar's tabs: the board first, then the pane's subjects. */
		tabs: { value: T; label: string; icon: IconSlot; count?: number; warn?: boolean }[];
		/** The tab chosen on a phone: the board's, or the subject the pane shows over it. */
		value: T;
		onChoose: (value: T) => void;
		/** Showing the board to someone: the bar can't be used, so the pane stays shut. */
		locked?: boolean;
		pane: Snippet;
		children: Snippet;
	}

	let {
		placement,
		label,
		room,
		tabs,
		value,
		onChoose,
		locked = false,
		pane,
		children
	}: Props = $props();

	const board = $derived(tabs[0]?.value);
	const over = $derived(!placement && value !== board);
	let barHeight = $state(0);
</script>

<!-- One structure whatever the screen, so turning a tablet never mounts the board again. On a
     phone the board gets the room above the bar (--panel-room), and a backdrop fixed to the
     screen stops at the bar too (--beside-bottom). -->
<div
	class="pane-screen"
	data-phone={!placement || undefined}
	style:--screen-room={room}
	style:--bar-height={placement ? undefined : `${barHeight}px`}
	style:--beside-bottom={placement ? undefined : `${barHeight}px`}
>
	<div class="board" inert={over}>
		<BesidePane {placement} {label} {room} solid pane={placement ? pane : undefined}
			>{@render children()}</BesidePane
		>
	</div>
	{#if over}
		<!-- Escape leaves the pane, as it left the sheet it replaced. -->
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<section
			class="over"
			aria-label={label}
			data-testid="pane-over"
			onkeydown={(event) => {
				if (event.key === 'Escape' && !event.defaultPrevented) onChoose(board);
			}}
		>
			{@render pane()}
		</section>
	{/if}
	{#if !placement}
		<div class="bar" data-testid="pane-bar" bind:offsetHeight={barHeight} inert={locked}>
			<Tabs
				bind:value={() => value, (chosen) => onChoose(chosen)}
				{tabs}
				{label}
				placement="bottom"
			/>
		</div>
	{/if}
</div>

<style>
	.pane-screen {
		position: relative;
		--room-above: max(0rem, calc(var(--screen-room) - var(--bar-height, 0rem)));
	}
	.pane-screen[data-phone] > .board {
		--panel-room: var(--room-above);
	}
	/* Over the board, edge to edge, in the board's own room above the bar. */
	.over {
		position: absolute;
		inset: 0 0 auto;
		z-index: var(--z-raised);
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		height: var(--room-above);
		/* The pane keeps its own inset inside each scroll box, so scroll bars meet the edge. */
		padding-inline: env(safe-area-inset-left) env(safe-area-inset-right);
		--pin-top: 0rem;
		--pin-background: var(--dialog-background, var(--surface));
		background: var(--dialog-background, var(--surface));
	}
	.bar {
		position: relative;
		z-index: var(--z-raised);
		--page-gutter: 0rem;
	}
</style>
