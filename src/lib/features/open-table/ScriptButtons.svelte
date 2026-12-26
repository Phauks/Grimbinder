<script lang="ts">
	import { SCRIPT_BUTTON } from '#lib/core/open-table/piece-colours.ts';
	import type { ScriptButton } from '#lib/core/open-table/script-buttons.ts';
	import type { ShownPiece } from '#lib/core/open-table/pieces.ts';

	/**
	 * The buttons an imported table's scripts put out, each on its piece or on the table, in the
	 * colours and at the size their maker gave them. The table hears the press (TableSurface).
	 */
	interface Props {
		buttons: readonly ScriptButton[];
		pieces: ReadonlyMap<string, ShownPiece>;
		/** Where a piece is drawn now, which is not where it lies while someone holds it. */
		placeOf: (piece: ShownPiece) => { x: number; y: number };
		offline: boolean;
	}
	let { buttons, pieces, placeOf, offline }: Props = $props();

	const shown = $derived(
		buttons.flatMap((button) => {
			const piece = button.on === undefined ? undefined : pieces.get(button.on);
			// Its piece is on its way here, or in a hand.
			if (button.on !== undefined && !piece) return [];
			const from = piece ? placeOf(piece) : { x: 0, y: 0 };
			return [{ button, x: from.x + button.x, y: from.y + button.y }];
		})
	);
</script>

{#each shown as { button, x, y } (button.id)}
	{@const words = button.kind === 'input' && button.value ? button.value : button.label}
	<svelte:element
		this={button.kind === 'label' ? 'span' : 'button'}
		type={button.kind === 'label' ? undefined : 'button'}
		role={button.kind === 'label' ? undefined : 'button'}
		class="script"
		data-script={button.kind === 'label' ? undefined : button.id}
		data-kind={button.kind}
		data-piece={button.on}
		disabled={button.kind === 'label' ? undefined : offline}
		title={button.tip}
		aria-label={button.kind === 'label' ? undefined : words || button.tip || button.label}
		style:left="calc({x} * var(--unit))"
		style:top="calc({y} * var(--unit))"
		style:width="calc({button.width} * var(--unit))"
		style:height="calc({button.height} * var(--unit))"
		style:font-size="calc({button.size} * var(--unit))"
		style:rotate="{button.turn}deg"
		style:background-color={button.clear || button.kind === 'label'
			? undefined
			: (button.colour ?? SCRIPT_BUTTON.ground)}
		style:color={button.ink ?? SCRIPT_BUTTON.ink}
		data-testid="open-table-script-button">{words}</svelte:element
	>
{/each}

<style>
	.script {
		position: absolute;
		display: grid;
		place-items: center;
		min-width: 0;
		min-height: 0;
		translate: -50% -50%;
		padding: 0;
		border: 0;
		border-radius: calc(0.4 * var(--unit));
		background: none;
		font-family: inherit;
		line-height: 1.1;
		text-align: center;
		white-space: pre;
		cursor: pointer;
	}
	.script[data-kind='label'] {
		pointer-events: none;
	}
	.script[data-kind='input'] {
		cursor: text;
	}
</style>
