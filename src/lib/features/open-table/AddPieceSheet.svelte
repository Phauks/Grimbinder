<script lang="ts">
	import type { TableAct } from '#lib/core/open-table/acts.ts';
	import { PIECE_COLOURS } from '#lib/core/open-table/piece-colours.ts';
	import {
		MAX_COPIES,
		MAX_WORDS,
		PIECE_SHAPES,
		type PieceShape
	} from '#lib/core/open-table/pieces.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import ColourSwatches from '#lib/ui/primitives/ColourSwatches.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';

	/** A new card, token or board for the open table: its words, its colour and how many. */
	interface Props {
		open: boolean;
		onadd: (piece: Omit<Extract<TableAct, { do: 'add' }>, 'do' | 'x' | 'y'>) => void;
	}
	let { open = $bindable(), onadd }: Props = $props();

	// What was added last stays, as the next one is often much the same.
	let shape = $state<PieceShape>('card');
	let words = $state('');
	let colour = $state<string>(PIECE_COLOURS[0].colour);
	let count = $state(1);

	function add() {
		onadd({ shape, words: words.trim(), colour, count: shape === 'board' ? 1 : count });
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
		<ChoiceGroup
			label={t('open-table.shape')}
			hideLabel
			layout="joined"
			value={shape}
			options={PIECE_SHAPES.map((value) => ({ value, label: t(`open-table.shape.${value}`) }))}
			onChange={(value) => (shape = value)}
		/>
		<TextField
			label={t('open-table.words')}
			value={words}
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
			onChange={(value) => (colour = (value ?? PIECE_COLOURS[0].colour).toLowerCase())}
		/>
		<NumberSelect
			label={t('open-table.howMany')}
			bind:value={count}
			min={1}
			max={MAX_COPIES}
			disabled={shape === 'board'}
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
	.form {
		display: grid;
		gap: var(--space-3);
	}
</style>
