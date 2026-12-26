<script lang="ts">
	import type { BluffParts } from '#lib/core/data/ruleset/read-bluff.ts';
	import { bluffDraft, withKind, withSmall, withTurns } from '#lib/core/word-games/bluff-edit.ts';
	import { wordSources } from '#lib/features/word-games/word-sources.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import type { Designer } from '../designer.svelte.ts';
	import DealingPiece from '../dealing/DealingPiece.svelte';
	import { roleChoices } from '../table/table-fields.ts';
	import { MOST_PLAYERS, changeBluff } from './round-games.ts';
	import { roundOf } from './round-screens.ts';
	import RoundScreens from './RoundScreens.svelte';

	/** A game of made-up answers' turn: the answers, picking the fakes out, and the points. */
	let { designer }: { designer: Designer } = $props();

	/** The fewest who can play, and the most of anything a table keeps (`read-bluff.ts`). */
	const LEAST = 3;
	const TURNS_MOST = 10;
	const POINTS_MOST = 99;
	const POINTS: readonly (keyof BluffParts['points'])[] = ['caught', 'all', 'away', 'honest'];

	const game = $derived(bluffDraft(designer.gameParts));
	const change = (to: (g: BluffParts) => BluffParts) => changeBluff(designer, to);
	const { turns, answers } = $derived(game);

	let chosen = $state<string>();
	const role = $derived(game.types.find(({ id }) => id === chosen) ?? game.types[0]);
</script>

<DealingPiece
	{designer}
	setup={game.setup}
	game={{ alignments: [], types: [] }}
	least={LEAST}
	most={MOST_PLAYERS}
	onPlayers={(min, max) => change((g) => ({ ...g, setup: { ...g.setup, min, max } }))}
/>
<RoundScreens {designer} screens={roundOf({ kind: 'bluff', game }).screens}>
	{#snippet card()}
		{#if role}
			<span class="kind">{t('word-games.youAre')}</span>
			<strong>{role.one}</strong>
			<span class="kind"
				>{t(role.rest ? 'round-designer.bluff.makeUp' : 'round-designer.bluff.realAnswer')}</span
			>
		{/if}
	{/snippet}
	{#snippet settings(screen)}
		{#if screen === 'answers'}
			<Select
				label={t('round-designer.bluff.kind')}
				value={answers.kind}
				options={wordSources.questionKinds.map(({ id, name }) => ({ value: id, label: name }))}
				placeholder={t('word-games.allKinds')}
				onChange={(kind) => change((g) => withKind(g, kind))}
				onClear={() => change((g) => withKind(g, undefined))}
				testid="round-kind"
			/>
			<TextField
				label={t('round-designer.bluff.guesser')}
				value={answers.guesser.one}
				oninput={(one) => change((g) => ({ ...g, answers: { ...g.answers, guesser: { one } } }))}
				testid="round-guesser"
			/>
			<Select
				label={t('round-designer.card')}
				value={role?.id}
				options={roleChoices({ types: game.types, alignments: [] })}
				onChange={(id) => (chosen = id)}
				testid="round-card"
			/>
		{:else if screen === 'guess'}
			<NumberSelect
				label={t('round-designer.bluff.most')}
				min={1}
				max={TURNS_MOST}
				value={turns.most}
				onchange={(most) => change((g) => withTurns(g, { most }))}
				testid="round-most"
			/>
			<NumberSelect
				label={t('round-designer.bluff.first')}
				min={1}
				max={turns.most}
				value={turns.first}
				onchange={(first) => change((g) => withTurns(g, { first }))}
				testid="round-first"
			/>
			<NumberSelect
				label={t('round-designer.bluff.smallUpTo')}
				max={game.setup.max}
				value={turns.small?.upTo ?? 0}
				format={(n) => (n ? t('table-designer.players', { count: n }) : t('common.none'))}
				onchange={(upTo) => change((g) => withSmall(g, { upTo }))}
				testid="round-small"
			/>
			<NumberSelect
				label={t('round-designer.bluff.smallFirst')}
				min={1}
				max={turns.most}
				value={turns.small?.first ?? turns.first}
				disabled={!turns.small}
				onchange={(first) => change((g) => withSmall(g, { first }))}
				testid="round-small-first"
			/>
		{:else}
			{#each POINTS as points (points)}
				<NumberSelect
					label={t(`round-designer.bluff.${points}`)}
					max={POINTS_MOST}
					value={game.points[points]}
					onchange={(n) => change((g) => ({ ...g, points: { ...g.points, [points]: n } }))}
					testid="round-{points}"
				/>
			{/each}
		{/if}
	{/snippet}
</RoundScreens>
