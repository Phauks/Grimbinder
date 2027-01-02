<script lang="ts" module>
	/** More dice than this are drawn flat, so that a weak device keeps up. */
	const MOST_SOLID = 40;
</script>

<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import type { PieceFace, ShownPiece } from '#lib/core/open-table/pieces.ts';
	import { SCRIPT_PIECE } from '#lib/core/open-table/piece-colours.ts';
	import { roomTablePicturePath } from '#lib/core/sync/room-table.ts';
	import { animationsOn } from '#lib/ui/animations.svelte.ts';
	import { dieStyle, picturesOf } from '#lib/features/dice-sets/die-style.ts';
	import { myDice } from '#lib/features/dice-sets/dice-sets.svelte.ts';
	import type { Landed } from './dice-3d/dice-stage.ts';
	import type { DiceTools } from './dice-3d/dice-tools.ts';
	import { tableRoomOf } from './piece-look.ts';
	import { pieceName } from './piece-words.ts';
	import type { SurfaceView } from './surface-view.svelte.ts';

	/**
	 * The open table's dice as solid ones over it, in the look this person chose (Trevor,
	 * 2027-01-01: "Dice should be able to render as 3d and emulate true rolling"). Where a device
	 * can't draw them, or there are too many, `onsolid` says so and DieFace draws each one flat.
	 */
	interface Props {
		pieces: readonly ShownPiece[];
		placeOf: (piece: ShownPiece) => { x: number; y: number };
		/** The one this person is dragging, and those others are. */
		isHeld: (id: string) => boolean;
		view: SurfaceView;
		/** Told whether they are drawn here now. */
		onsolid: (solid: boolean) => void;
		/** Dice came to lie after a roll. */
		onlanded: (landed: Landed) => void;
		/** The dice this person has up close for a Big roll, in order; none when they don't. */
		lined: readonly string[];
		picked: ReadonlySet<string>;
		onpick: (id: string) => void;
		/** The place between those was pressed. */
		onclose: () => void;
	}
	let { pieces, placeOf, isHeld, view, onsolid, onlanded, lined, picked, onpick, onclose }: Props =
		$props();
	const room = tableRoomOf();

	let canvas = $state.raw<HTMLCanvasElement>();
	let tools = $state.raw<DiceTools>();
	let stage = $state.raw<InstanceType<DiceTools['DiceStage']>>();
	let failed = $state(false);
	let rolling = $state(false);

	const dice = $derived(pieces.filter((piece) => piece.die));
	const wanted = $derived(dice.length > 0 && dice.length <= MOST_SOLID && !failed);

	onMount(() => () => stage?.dispose());
	// Fetched with the first die, as most tables have none.
	$effect(() => {
		if (!dice.length || tools) return;
		void import('./dice-3d/dice-tools.ts').then(
			(loaded) => (tools = loaded),
			() => (failed = true)
		);
	});
	$effect(() => {
		if (!wanted || !tools || !canvas) return;
		const { DiceStage, dicePhotos, throwAside } = tools;
		const on = canvas;
		let gone = false;
		let made: typeof stage;
		void dicePhotos().then((photos) => {
			if (gone) return;
			try {
				const told = (now: boolean, landed: Landed) => {
					rolling = now;
					if (landed.size) onlanded(landed);
				};
				made = new DiceStage(on, photos, told, throwAside);
				stage = made;
			} catch {
				// No WebGL here.
				failed = true;
			}
		});
		return () => {
			gone = true;
			made?.dispose();
			stage = undefined;
			rolling = false;
		};
	});

	/** The makers' pictures as they load; a side shows its words until then. */
	let pictures = $state.raw<ReadonlyMap<string, CanvasImageSource>>(new Map());
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- nothing is drawn from it
	const asked = new Set<string>();
	const keyOf = ({ file, square, over }: NonNullable<PieceFace['picture']>) =>
		`${file} ${square ? `${square.columns} ${square.rows} ${square.at}` : ''} ${over ?? ''}`;
	$effect(() => {
		if (!stage || !tools) return;
		const { facePicture } = tools;
		for (const { die } of dice)
			for (const { picture } of die?.faces ?? []) {
				if (!picture || asked.has(keyOf(picture))) continue;
				const key = keyOf(picture);
				asked.add(key);
				void facePicture(picture, roomTablePicturePath(room() ?? '', picture.file)).then(
					(image) => (pictures = new Map([...pictures, [key, image]])),
					// Asked for again when the table is next drawn.
					() => asked.delete(key)
				);
			}
	});

	onMount(() => void myDice.load());
	/** The pictures of this person's own dice as they load; a side shows its number until then. */
	let ownPictures = $state.raw<ReadonlyMap<string, CanvasImageSource>>(new Map());
	$effect(() => {
		if (!stage || !tools) return;
		const { loadedPicture } = tools;
		for (const picture of picturesOf(myDice.design.sides)) {
			if (asked.has(picture)) continue;
			asked.add(picture);
			void loadedPicture(picture).then(
				(image) => (ownPictures = new Map([...ownPictures, [picture, image]])),
				// Not a picture this browser can read: its number stays.
				() => undefined
			);
		}
	});

	const shown = $derived.by(() => {
		if (!tools) return [];
		const own = new Map(dice.map((piece) => [piece.id, piece]));
		return tools.tableDice(pieces, placeOf).map((die) => {
			const piece = own.get(die.id)!;
			const colour = piece.face.colour ?? SCRIPT_PIECE;
			const faces = piece.die!.faces?.map(({ words, picture }, side) => {
				const image = picture && pictures.get(keyOf(picture));
				return image ? { picture: image, whole: true } : { words: words ?? String(side + 1) };
			});
			const sides = piece.die!.faces?.map(({ words, picture }) =>
				picture ? `${keyOf(picture)} ${pictures.has(keyOf(picture))}` : words
			);
			const { design } = myDice;
			const { look } = design;
			// What a maker put on a die is part of their game, and so is its colour.
			const style = faces
				? { look, colour, key: JSON.stringify([look, colour, sides]), faces }
				: dieStyle(design, die.sides, colour, ownPictures);
			return { ...die, held: isHeld(die.id), style };
		});
	});

	$effect(() => {
		const { width, height, left, top, scale, table } = view;
		stage?.look({ width, height, left, top, scale, table });
	});
	$effect(() => {
		const moves = animationsOn();
		stage?.show(shown, moves, lined);
		onsolid(!!stage);
	});

	// Without the sight of a roll its dice still come to lie where everyone else sees them land.
	let before = new Map<string, number>();
	$effect(() => {
		const now = new Map(shown.map(({ id, rolls }) => [id, rolls]));
		const rolled = shown.filter(({ id, rolls, big }) => !big && rolls > (before.get(id) ?? rolls));
		before = now;
		untrack(() => {
			if (!tools || !rolled.length || (stage && animationsOn())) return;
			const { endOf, lieOf, throwAside } = tools;
			const lies = new Map(shown.map((die) => [die.id, lieOf(die)]));
			void throwAside({ thrown: rolled, all: shown, lies, table: view.table }).then((flights) =>
				onlanded(new Map(flights.map((flight) => [flight.id, endOf(flight)])))
			);
		});
	});
	/** The dice up close, and where each of them is. */
	const close = $derived.by(() => {
		const these = lined.flatMap((id) => dice.find((piece) => piece.id === id) ?? []);
		if (!tools || !stage || !these.length || !view.width || !view.height) return undefined;
		const { places, width } = tools.bigPlaces(
			these.map(({ die }) => die!.sides),
			{ width: view.width, height: view.height }
		);
		return { width, dice: these.map((piece, i) => ({ piece, ...places[i] })) };
	});
	function lost(on: HTMLCanvasElement) {
		const give = (event: Event) => {
			event.preventDefault();
			failed = true;
		};
		on.addEventListener('webglcontextlost', give);
		return () => on.removeEventListener('webglcontextlost', give);
	}
</script>

<svelte:window onpointerdown={() => stage?.letGo()} />

{#if wanted}
	<canvas
		bind:this={canvas}
		aria-hidden="true"
		data-rolling={rolling || undefined}
		{@attach lost}
		data-testid="open-table-dice"
	></canvas>
{/if}
{#if close}
	<!-- The Big button closes it with a keyboard. -->
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		class="close-up"
		style:--die="{close.width}px"
		onpointerdown={(event) => event.stopPropagation()}
		onclick={onclose}
		data-testid="open-table-big-roll"
	>
		{#each close.dice as { piece, x, y } (piece.id)}
			<button
				type="button"
				style:left="{x}px"
				style:top="{y}px"
				aria-pressed={picked.has(piece.id)}
				aria-label={pieceName(piece)}
				onclick={(event) => {
					event.stopPropagation();
					onpick(piece.id);
				}}
			></button>
		{/each}
	</div>
{/if}

<style>
	/* Over the pieces, which hear every press through it. */
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
	.close-up {
		position: absolute;
		inset: 0;
	}
	button {
		position: absolute;
		width: calc(var(--die) * 1.32);
		min-width: var(--tap-target);
		padding: 0;
		border: 0;
		background: none;
		aspect-ratio: 1;
		border-radius: 22%;
		translate: -50% -50%;
	}
	button[aria-pressed='true'] {
		outline: calc(0.2 * var(--u)) solid var(--accent);
	}
</style>
