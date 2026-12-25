<script lang="ts">
	import type { PlaceParts } from '#lib/core/data/ruleset/read-place.ts';
	import {
		placeDraft,
		withLastAccusations,
		withStraightBack
	} from '#lib/core/word-games/place-edit.ts';
	import ClockInputs from '#lib/features/one-night/ClockInputs.svelte';
	import PlaceCard from '#lib/features/word-games/PlaceCard.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import type { Designer } from '../designer.svelte.ts';
	import DealingPiece from '../dealing/DealingPiece.svelte';
	import { roleChoices } from '../table/table-fields.ts';
	import { MOST_PLAYERS, changePlace } from './round-games.ts';
	import { roundOf } from './round-screens.ts';
	import RoundScreens from './RoundScreens.svelte';

	/** A game of places' round: its cards, the questions, the accusations and the points. */
	let { designer }: { designer: Designer } = $props();

	/** The fewest who can play, and the most of anything a table keeps (`read-place.ts`). */
	const LEAST = 3;
	const EACH_MOST = 10;
	const POINTS_MOST = 99;
	const POINTS: readonly (keyof PlaceParts['points'])[] = [
		'caught',
		'accuser',
		'escaped',
		'named',
		'framed'
	];

	const game = $derived(placeDraft(designer.gameParts));
	const change = (to: (g: PlaceParts) => PlaceParts) => changePlace(designer, to);

	let chosen = $state<string>();
	const role = $derived(game.types.find(({ id }) => id === chosen) ?? game.types[0]);
	const [place] = $derived(game.places);
</script>

<DealingPiece
	{designer}
	setup={game.setup}
	{game}
	least={LEAST}
	most={MOST_PLAYERS}
	onPlayers={(min, max) => change((g) => ({ ...g, setup: { ...g.setup, min, max } }))}
/>
<RoundScreens {designer} screens={roundOf({ kind: 'place', game }).screens}>
	{#snippet card()}
		{#if role}
			<PlaceCard
				rules={game}
				card={role.rest
					? { odd: false, place: place?.name ?? '', role: place?.roles?.[0] }
					: { odd: true }}
			/>
		{/if}
	{/snippet}
	{#snippet settings(screen)}
		{#if screen === 'cards'}
			<Select
				label={t('round-designer.card')}
				value={role?.id}
				options={roleChoices(game)}
				onChange={(id) => (chosen = id)}
				testid="round-card"
			/>
		{:else if screen === 'questions'}
			<div class="wide">
				<ClockInputs
					seconds={game.questions.seconds}
					onChange={(seconds) => change((g) => ({ ...g, questions: { ...g.questions, seconds } }))}
				/>
			</div>
			<Toggle
				label={t('round-designer.place.straightBack')}
				checked={!!game.questions.straightBack}
				onChange={(on) => change((g) => withStraightBack(g, on))}
			/>
		{:else if screen === 'accuse'}
			<NumberSelect
				label={t('round-designer.place.each')}
				min={1}
				max={EACH_MOST}
				value={game.accusations.each}
				onchange={(each) => change((g) => ({ ...g, accusations: { ...g.accusations, each } }))}
				testid="round-each"
			/>
			<Toggle
				label={t('round-designer.place.last')}
				checked={!!game.accusations.last}
				onChange={(on) => change((g) => withLastAccusations(g, on))}
			/>
		{:else}
			{#each POINTS as points (points)}
				<NumberSelect
					label={t(`round-designer.place.${points}`)}
					max={POINTS_MOST}
					value={game.points[points]}
					onchange={(n) => change((g) => ({ ...g, points: { ...g.points, [points]: n } }))}
					testid="round-{points}"
				/>
			{/each}
		{/if}
	{/snippet}
</RoundScreens>

<style>
	.wide {
		grid-column: 1 / -1;
	}
</style>
