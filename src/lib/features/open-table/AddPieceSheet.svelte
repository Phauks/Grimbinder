<script lang="ts">
	import type { TableAct } from '#lib/core/open-table/acts.ts';
	import { PIECE_COLOURS } from '#lib/core/open-table/piece-colours.ts';
	import {
		MAX_COPIES,
		MAX_WORDS,
		canHold,
		PIECE_SHAPES,
		type PieceShape
	} from '#lib/core/open-table/pieces.ts';
	import { DIE_SIDES, type DieSides } from '#lib/core/open-table/live-parts.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import ColourSwatches from '#lib/ui/primitives/ColourSwatches.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';

	/** A new piece for the open table, its words, its colour and how many, a deck of cards, or a hidden area. */
	interface Props {
		open: boolean;
		onadd: (
			piece: Omit<Extract<TableAct, { do: 'add' }>, 'do' | 'x' | 'y'> | 'deck' | 'area'
		) => void;
	}
	let { open = $bindable(), onadd }: Props = $props();

	// What was added last stays, as the next one is often much the same.
	let shape = $state<PieceShape | 'deck' | 'area'>('card');
	let words = $state('');
	/** Until one is picked: felt for a tray, and red, which shows on it, for the rest. */
	const RED = PIECE_COLOURS[0].colour;
	const FELT = PIECE_COLOURS.find(({ id }) => id === 'green')!.colour;
	let ownColour = $state<string>();
	const colour = $derived(ownColour ?? (shape === 'tray' ? FELT : RED));
	let count = $state(1);
	let sides = $state<number>(6);

	/** Cards, tokens and dice; the rest are added one at a time. */
	const many = $derived(
		shape === 'die' || (shape !== 'deck' && shape !== 'area' && canHold(shape))
	);
	/** What these are is said where the words of the rest are written. */
	const said = $derived(
		shape === 'deck'
			? t('open-table.deckText')
			: shape === 'area'
				? t('open-table.areaText')
				: undefined
	);

	function add() {
		if (shape === 'deck' || shape === 'area') onadd(shape);
		else
			onadd({
				shape,
				words: words.trim(),
				colour,
				count: many ? count : 1,
				...(shape === 'die' ? { sides: sides as DieSides } : {})
			});
		words = '';
		open = false;
	}
</script>

<BottomSheet bind:open title={t('open-table.add')}>
	<form
		class="form"
		onsubmit={(event) => {
			event.preventDefault();
			add();
		}}
	>
		<div class="what">
			<Select
				label={t('open-table.shape')}
				value={shape}
				options={([...PIECE_SHAPES, 'deck', 'area'] as const).map((value) => ({
					value,
					label: t(`open-table.shape.${value}`)
				}))}
				onChange={(value) => (shape = value)}
				testid="open-table-shape"
			/>
			<NumberSelect
				label={t('open-table.sides')}
				bind:value={sides}
				max={20}
				values={DIE_SIDES}
				format={(n) => (n === 2 ? t('open-table.coin') : String(n))}
				disabled={shape !== 'die'}
				testid="open-table-sides"
			/>
		</div>
		<TextField
			label={t('open-table.words')}
			value={said ?? words}
			disabled={said !== undefined}
			maxlength={MAX_WORDS}
			oninput={(value) => (words = value)}
			testid="open-table-words"
		/>
		<ColourSwatches
			label={t('open-table.colour')}
			customLabel={t('open-table.colour.any')}
			options={PIECE_COLOURS.map(({ id, colour }) => ({
				value: colour,
				label: t(`open-table.colour.${id}`),
				colour
			}))}
			value={colour}
			disabled={shape === 'area'}
			onChange={(value) => (ownColour = value?.toLowerCase())}
		/>
		<NumberSelect
			label={t('open-table.howMany')}
			bind:value={count}
			min={1}
			max={MAX_COPIES}
			disabled={!many}
			testid="open-table-count"
		/>
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={add}
			submit
			confirmLabel={t('open-table.putOut')}
			confirmIcon="add"
		/>
	</form>
</BottomSheet>

<style>
	.what {
		display: grid;
		grid-template-columns: 2fr 1fr;
		gap: var(--space-3);
	}
	.form {
		display: grid;
		gap: var(--space-3);
	}
</style>
