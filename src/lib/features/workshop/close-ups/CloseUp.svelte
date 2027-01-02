<script lang="ts">
	import type { BackgroundScene } from '#lib/core/backgrounds/background-file.ts';
	import { readBackgroundFile } from '#lib/core/backgrounds/background-file.ts';
	import { readDiceSetFile } from '#lib/core/dice-sets/dice-set-file.ts';
	import { readClockFile } from '#lib/core/nomination-clock/clock-file.ts';
	import { readThemeFile } from '#lib/core/themes/theme-file.ts';
	import type { TableFile } from '#lib/core/modes/types.ts';
	import { tableKindOf } from '#lib/core/data/ruleset/table-kinds.ts';
	import type { CloseUp } from '#lib/core/workshop/close-up-kinds.ts';
	import BoardBackdrop from '#lib/features/board/BoardBackdrop.svelte';
	import SceneThumb from '#lib/features/board/SceneThumb.svelte';
	import DicePreview from '#lib/features/dice-sets/DicePreview.svelte';
	import ClockPreview from '#lib/features/nomination-clock/ClockPreview.svelte';
	import CardFace from '#lib/features/word-games/CardFace.svelte';
	import WordCard from '#lib/features/word-games/WordCard.svelte';
	import BoardCloseUp from './BoardCloseUp.svelte';
	import CloseUpStage from './CloseUpStage.svelte';
	import LaurelCloseUp from './LaurelCloseUp.svelte';
	import { sampleSeats } from './sample.ts';
	import TableCloseUp from './TableCloseUp.svelte';
	import ThemeCloseUp from './ThemeCloseUp.svelte';
	import WaveCloseUp from './WaveCloseUp.svelte';

	/**
	 * One moment of a Workshop item in use, filling its positioned parent (Trevor, 2026-12-31,
	 * picked "A: Close-up"), drawn with the app's own pieces so it always looks as the app does.
	 * It is a picture: nothing in it can be pressed, and what it is of is said beside it.
	 */
	interface Props {
		shown: CloseUp;
		/** The item's id, or anything else that is always the same for it. */
		id: string;
		/** A background moves, for the one large picture on a page. */
		live?: boolean;
	}
	let { shown, id, live = false }: Props = $props();

	const file = $derived('file' in shown ? shown.file : undefined);
	const scene = $derived.by((): BackgroundScene | undefined => {
		const read = shown.show === 'background' ? readBackgroundFile(file) : undefined;
		return read?.ok ? read.file.scene : undefined;
	});
	const theme = $derived(shown.show === 'theme' ? readThemeFile(file) : undefined);
	const clock = $derived(shown.show === 'clock' ? readClockFile(file) : undefined);
	const dice = $derived(shown.show === 'dice-set' ? readDiceSetFile(file) : undefined);
	/** A game that is held up or drawn on is on the paper itself. */
	const onPaper = $derived.by(() => {
		if (shown.show !== 'table') return false;
		const { game } = shown.file as TableFile;
		return (
			tableKindOf(game) === 'quick' ||
			(tableKindOf(game) === 'word' && (game as { clues?: { by?: string } }).clues?.by === 'draw')
		);
	});
</script>

<div class="close-up" class:paper={onPaper} data-close-up={shown.show} aria-hidden="true" inert>
	{#if shown.show === 'sounds'}
		<WaveCloseUp sounds={shown.sounds} />
	{:else if theme?.ok}
		<ThemeCloseUp file={theme.theme} />
	{:else if scene}
		<CloseUpStage>
			{#snippet behind()}
				{#if live}<BoardBackdrop contained layers={scene.layers} />{:else}<SceneThumb
						{scene}
					/>{/if}
			{/snippet}
			{#snippet children(unit)}<BoardCloseUp seats={sampleSeats()} {unit} />{/snippet}
		</CloseUpStage>
	{:else if shown.show !== 'background' && shown.show !== 'theme'}
		<CloseUpStage inView={shown.show === 'clock' ? 0.72 : 1}>
			{#snippet children(unit)}
				{#if shown.show === 'board'}
					<BoardCloseUp seats={shown.seats} {unit} />
				{:else if shown.show === 'table'}
					<TableCloseUp file={shown.file as TableFile} />
				{:else if shown.show === 'laurel' || shown.show === 'laurel-motion'}
					<LaurelCloseUp {file} motion={shown.show === 'laurel-motion'} {id} {unit} />
				{:else if clock?.ok}
					<div class="clock"><ClockPreview clock={clock.clock} counted={5} still /></div>
				{:else if dice?.ok}
					<div class="dice"><DicePreview design={dice.set} /></div>
				{:else if shown.show === 'words'}
					<div class="card">
						<CardFace><WordCard word={shown.word} category={shown.list} /></CardFace>
					</div>
				{:else if shown.show === 'question'}
					<div class="asked">
						<p>{shown.question}</p>
						<strong>{shown.answer}</strong>
					</div>
				{:else if shown.show === 'card'}
					<div class="asked"><strong>{shown.text}</strong></div>
				{/if}
			{/snippet}
		</CloseUpStage>
	{/if}
</div>

<style>
	.close-up {
		position: absolute;
		inset: 0;
		background: var(--page-background);
		color: var(--on-surface);
		text-align: start;
	}
	.paper {
		background: var(--token-face);
		color: var(--on-token);
	}
	.clock {
		position: absolute;
		top: 50%;
		left: 50%;
		width: 24rem;
		translate: -50% -50%;
	}
	.dice {
		position: absolute;
		top: 50%;
		left: 50%;
		width: 20rem;
		translate: -50% -50%;
	}
	.card {
		display: grid;
		place-items: center;
		height: 100%;
		--card-face: 13.2rem;
		--card-face-text: 1.15rem;
	}
	.asked {
		display: grid;
		align-content: center;
		justify-items: center;
		gap: var(--space-3);
		box-sizing: border-box;
		height: 100%;
		padding: var(--space-4) var(--space-5);
		text-align: center;
		text-wrap: balance;
	}
	.asked p {
		margin: 0;
		font-size: 1.2rem;
	}
	.asked strong {
		color: var(--heading);
		font-size: 2.2rem;
		line-height: calc(1.2 * var(--line-spacing));
	}
</style>
