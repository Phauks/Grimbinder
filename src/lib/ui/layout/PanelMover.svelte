<script lang="ts" generics="V extends string">
	import { tick } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { announce } from '#lib/ui/announce.svelte.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import {
		SIDEBAR,
		VIDEOS,
		placeOf,
		type Column,
		type PanelId,
		type Side,
		type Spot
	} from './arrangement.ts';
	import { dragPanel } from './drag-panel.ts';
	import PanelEdge from './PanelEdge.svelte';
	import type { PanelLayout } from './panel-layout.svelte.ts';
	import { zonesFor, type Rect, type Zone } from './panel-zones.ts';

	/**
	 * Moving a game's panels round its board (plan M225): every panel is covered by its name, and
	 * the sidebar by the names of its views, each dragged to where it should be; the call's
	 * videos are covered by theirs, by the board too. Pressing one
	 * instead lists the same places, for a keyboard. What is under it can't be used until Done.
	 */
	interface Props {
		layout: PanelLayout<V>;
		/** The game's screen, whose panels these are (PaneScreen). */
		screen: HTMLElement | undefined;
	}

	let { layout, screen }: Props = $props();

	let over = $state<HTMLElement>();
	/** Where each panel is, and the board with what is fixed over it, within this layer. */
	let rects = $state.raw<ReadonlyMap<PanelId<V>, Rect>>(new Map());
	let board = $state.raw<Rect>({ left: 0, top: 0, width: 0, height: 0 });
	/** The videos while they are by the board (CallBeside). */
	let videos = $state.raw<Rect>();
	$effect(() => {
		void layout.shown;
		void layout.videos;
		if (!screen || !over) return;
		const at = screen;
		const layer = over;
		const measure = () => {
			const from = layer.getBoundingClientRect();
			const rect = (node: Element): Rect => {
				const { left, top, width, height } = node.getBoundingClientRect();
				return { left: left - from.left, top: top - from.top, width, height };
			};
			const panes = [...at.querySelectorAll<HTMLElement>('[data-panel]')];
			const faces = at.querySelector('[data-videos]');
			if (faces) resized.observe(faces);
			const place = faces && rect(faces);
			videos = place?.width ? place : undefined;
			rects = new Map(panes.map((pane) => [pane.dataset.panel as PanelId<V>, rect(pane)]));
			const main = panes[0]?.parentElement?.firstElementChild;
			if (main) resized.observe(main);
			if (main) board = { ...rect(main), top: 0, height: from.height };
		};
		const resized = new ResizeObserver(measure);
		measure();
		resized.observe(layer);
		for (const pane of at.querySelectorAll('[data-panel]')) resized.observe(pane);
		return () => resized.disconnect();
	});

	const name = (panel: PanelId<V>) => layout.face(panel)?.label ?? t('room.panels.sidebar');
	const icon = (panel: PanelId<V>) => layout.face(panel)?.icon ?? 'preview';
	/** The panels in the place a covered one stands for. */
	const placed = (panel: PanelId<V>) => placeOf(layout.shown, panel) ?? [panel];
	const inside = $derived(layout.faces.filter((face) => !layout.holds(face.value)));

	function spotName(panel: PanelId<V>, spot: Spot<V>): string {
		if (spot.kind === 'inside')
			return t(panel === VIDEOS ? 'room.panels.underBoard' : 'room.panels.inside');
		if (spot.kind === 'side') return t(`room.panels.${spot.side}`);
		const beside = layout.face(spot.panel)?.label ?? t('room.panels.theSidebar');
		return t(`room.panels.${spot.kind}`, { panel: beside });
	}

	async function move(panel: PanelId<V>, spot: Spot<V>) {
		const said = name(panel);
		layout.move(panel, spot);
		announce(t('room.panels.moved', { panel: said }));
		await tick();
		over
			?.querySelector<HTMLElement>(`[data-chip="${panel}"] button`)
			?.focus({ preventScroll: true });
	}

	let held = $state.raw<{ panel: PanelId<V>; x: number; y: number }>();
	/** Escape let go of it; the pointer still down moves nothing more. */
	let letGo = false;
	/** By every panel, those behind another tab too. */
	const everyRect = $derived(
		new Map([...rects].flatMap(([first, rect]) => placed(first).map((panel) => [panel, rect])))
	);
	const zones = $derived<Zone<V>[]>(
		held ? zonesFor(layout.spots(held.panel), held.panel, everyRect, board) : []
	);
	const under = $derived(
		held &&
			zones.find(
				({ rect }) =>
					held!.x >= rect.left &&
					held!.x <= rect.left + rect.width &&
					held!.y >= rect.top &&
					held!.y <= rect.top + rect.height
			)
	);

	const drag = (panel: PanelId<V>) =>
		dragPanel({
			onmove: (x, y) => {
				const from = over?.getBoundingClientRect();
				if (from && !letGo) held = { panel, x: x - from.left, y: y - from.top };
			},
			onend: (released) => {
				const spot = under?.spot;
				held = undefined;
				letGo = false;
				if (released && spot) void move(panel, spot);
			}
		});

	const done = () => (layout.moving = false);
	function onkeydown(event: KeyboardEvent) {
		if (event.key !== 'Escape' || event.defaultPrevented) return;
		if (event.target instanceof Element && event.target.closest('[data-state="open"]')) return;
		event.preventDefault();
		if (held) {
			held = undefined;
			letGo = true;
		} else done();
	}
	/** The keyboard starts on Done, as in a dialog. */
	const focusDone = (node: HTMLElement) =>
		node.querySelector<HTMLElement>('button:last-of-type')?.focus({ preventScroll: true });
	/** Every column's grip, on the board's side of it, and the one between two panels. */
	const grips = $derived(
		(['left', 'right'] as const).flatMap((side) =>
			layout.shown[side].flatMap((column, at) => {
				const [top, under] = column.map((place) => rects.get(place[0]));
				if (!top) return [];
				const x = side === 'left' ? top.left + top.width : top.left;
				const width = { side, at, column, x, y: board.height / 2, split: undefined };
				if (!under) return [width];
				const split = () => top.height + under.height;
				return [width, { ...width, x: top.left + top.width / 2, y: under.top, split }];
			})
		)
	);
	interface Grip {
		side: Side;
		at: number;
		column: Column<V>;
		x: number;
		y: number;
		split: (() => number) | undefined;
	}
	const place = ({ left, top, width, height }: Rect) =>
		`left:${left}px;top:${top}px;width:${width}px;height:${height}px`;
</script>

<svelte:window {onkeydown} />

{#snippet chip(panel: PanelId<V>)}
	<div
		class="chip"
		data-chip={panel}
		data-held={held?.panel === panel || undefined}
		{@attach drag(panel)}
	>
		<Menu
			label={name(panel)}
			items={layout.spots(panel).map((spot) => ({
				value: `${spot.kind}:${'side' in spot ? spot.side : 'panel' in spot ? spot.panel : ''}`,
				label: spotName(panel, spot),
				onSelect: () => void move(panel, spot)
			}))}
		>
			{#snippet trigger()}{@render face(panel)}{/snippet}
		</Menu>
	</div>
{/snippet}
{#snippet face(panel: PanelId<V>)}<span class="face"><Icon name={icon(panel)} />{name(panel)}</span
	>{/snippet}

<div
	class="mover"
	bind:this={over}
	role="group"
	aria-label={t('room.panels.move')}
	data-testid="panel-mover"
	data-dragging={!!held || undefined}
>
	{#each rects as [panel, rect] (panel)}
		<div
			class="panel"
			style={place(rect)}
			data-testid="mover-panel"
			data-of={panel}
			{@attach moreGlow}
		>
			<div class="views">
				{#each placed(panel) as own (own)}{@render chip(own)}{/each}
			</div>
			{#if panel === SIDEBAR}
				<div class="views">
					{#each inside as view (view.value)}{@render chip(view.value)}{/each}
				</div>
			{/if}
		</div>
	{/each}
	{#if videos && !layout.holds(VIDEOS)}
		<div class="panel" style={place(videos)} data-testid="mover-videos" {@attach moreGlow}>
			{@render chip(VIDEOS)}
		</div>
	{/if}
	{#each zones as zone (JSON.stringify(zone.spot))}
		<div
			class="zone"
			style={place(zone.rect)}
			data-here={zone === under || undefined}
			data-testid="mover-zone"
			data-spot={zone.spot.kind === 'side' ? zone.spot.side : zone.spot.kind}
		></div>
	{/each}
	{#each held ? [] : (grips as Grip[]) as { x, y, split, ...of } (`${of.column.join()}${!!split}`)}
		<div class="grip" data-side={split ? undefined : of.side} style:left="{x}px" style:top="{y}px">
			<PanelEdge {layout} {split} {...of} />
		</div>
	{/each}
	<div class="bar" style:left="{board.left}px" style:width="{board.width}px">
		<div class="card" {@attach focusDone}>
			<p>{t('room.panels.how')}</p>
			<Button variant="quiet" disabled={layout.usual} onclick={() => layout.reset()}
				>{t('room.panels.reset')}</Button
			>
			<Button variant="accent" data-way-back onclick={done}>{t('room.panels.done')}</Button>
		</div>
	</div>
	{#if held}<div class="ghost" style:left="{held.x}px" style:top="{held.y}px" aria-hidden="true">
			{@render face(held.panel)}
		</div>{/if}
</div>

<style>
	.mover {
		position: absolute;
		inset: 0 0 auto;
		z-index: var(--z-raised);
		height: var(--room-above);
		overflow: hidden;
		user-select: none;
	}
	.panel {
		position: absolute;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		align-items: center;
		justify-content: safe center;
		overflow: hidden auto;
		padding: var(--space-3);
		border: var(--card-border);
		background: var(--panel-cover);
	}
	.views {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		justify-content: center;
	}
	.chip {
		cursor: grab;
		touch-action: none;
	}
	.chip > :global(button) {
		cursor: inherit;
		touch-action: none;
	}
	.chip[data-held] {
		opacity: 0.4;
	}
	.face {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
		padding-inline: var(--space-3);
		border-radius: var(--button-radius);
		background: var(--surface-raised);
		box-shadow: var(--button-ring);
		color: var(--on-surface);
		font: var(--button-font);
		white-space: nowrap;
	}
	/* As big as a finger needs, over the board rather than the names on the panel. */
	.grip {
		position: absolute;
		width: var(--tap-target);
		height: calc(2 * var(--tap-target));
		translate: -100% -50%;
	}
	.grip[data-side='left'] {
		translate: 0 -50%;
	}
	.grip:not([data-side]) {
		width: calc(2 * var(--tap-target));
		height: var(--tap-target);
		translate: -50% -50%;
	}
	.zone {
		position: absolute;
		box-sizing: border-box;
		border: 2px dashed var(--border); /* px-ok: a line */
		border-radius: var(--radius-md);
		pointer-events: none;
	}
	.zone[data-here] {
		border-color: var(--accent);
		background: var(--drop-here);
	}
	/* Over the board alone, under its top bar. */
	.bar {
		position: absolute;
		top: calc(var(--board-toolbar-height) + var(--space-2));
		display: flex;
		justify-content: center;
		pointer-events: none;
	}
	.card {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-inline: var(--space-2);
		padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4);
		border: var(--card-border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		pointer-events: auto;
	}
	.card > p {
		margin: 0;
	}
	.mover[data-dragging] .card {
		visibility: hidden;
	}
	.ghost {
		position: absolute;
		translate: -50% -50%;
		cursor: grabbing;
		pointer-events: none;
	}
	.mover[data-dragging] {
		cursor: grabbing;
	}
</style>
