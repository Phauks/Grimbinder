<script lang="ts">
	import {
		askDraft,
		askLeast,
		canBeInformed,
		canChangeCard,
		canVoteFinder,
		namersOf,
		soughtFor,
		withAnswerCount,
		withAnswerer,
		withAnswers,
		withAskCard,
		withAskPlayers,
		withAskSeconds,
		withFinder,
		withInformed,
		withMissed,
		withNeverAnswers,
		withSearch,
		type AnswerCounts,
		type AskEnd
	} from '#lib/core/word-games/ask-edit.ts';
	import type { AskRole } from '#lib/core/word-games/ask-rules.ts';
	import ClockInputs from '#lib/features/one-night/ClockInputs.svelte';
	import AskCard from '#lib/features/word-games/AskCard.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import type { Designer } from '../designer.svelte.ts';
	import { roleChoices } from '../table/table-fields.ts';
	import DealingPiece from '../dealing/DealingPiece.svelte';
	import ListChoice from './ListChoice.svelte';
	import { MOST_PLAYERS, changeAsk } from './round-games.ts';
	import { listOf, roundOf } from './round-screens.ts';
	import RoundScreens from './RoundScreens.svelte';

	/**
	 * A game of questions' round: what each role's card shows, the questions and who answers them,
	 * and who is looked for once the word is found or time is up. A setting that doesn't apply
	 * stays in its place, switched off.
	 */
	let { designer }: { designer: Designer } = $props();

	/** As many of an answer as a table counts (`read-ask.ts`). */
	const ANSWERS_MOST = 99;
	/** The one the drop-down lists for everyone, whom the file leaves out. */
	const EVERYONE = '';

	const game = $derived(askDraft(designer.gameParts));
	const change = (to: (g: typeof game) => typeof game) => changeAsk(designer, to);
	const { questions, ending } = $derived(game);

	let chosen = $state<string>();
	const role = $derived(
		game.types.find(({ id }) => id === chosen) ??
			game.types.find((r) => r.card === 'word') ??
			game.types[0]
	);
	const side = $derived(game.alignments.find(({ id }) => id === role?.alignment));
	const other = $derived(game.types.find(({ id }) => id !== role?.id)?.one ?? '');

	const named = (role: AskRole) => ({ value: role.id, label: role.one || role.id });
	const namers = (seek: string) => {
		const { everyone, roles } = namersOf(game, seek);
		return [
			...(everyone ? [{ value: EVERYONE, label: t('round-designer.everyone') }] : []),
			...roles.map(named)
		];
	};
	const shows = (['word', 'none'] as const).map((value) => ({
		value,
		label: t(`round-designer.ask.shows.${value}`)
	}));
	const COUNTED: readonly (keyof AnswerCounts)[] = ['yesNo', 'maybe', 'soClose'];
</script>

{#snippet search(end: AskEnd)}
	{@const now = ending[end]}
	<Select
		label={t('round-designer.ask.seek')}
		value={now?.seek}
		options={soughtFor(game).map(named)}
		placeholder={t('common.none')}
		disabled={!now}
		onChange={(seek) => change((g) => withSearch(g, end, { seek }))}
		testid="{end}-seek"
	/>
	<Select
		label={t('round-designer.ask.by')}
		value={now ? (now.by ?? EVERYONE) : undefined}
		options={now ? namers(now.seek) : []}
		placeholder={t('common.none')}
		disabled={!now}
		onChange={(by) => change((g) => withSearch(g, end, { by: by || undefined }))}
		testid="{end}-by"
	/>
	<div class="wide">
		<Toggle
			label={t('round-designer.ask.talk')}
			checked={now?.seconds !== undefined}
			disabled={now?.by === undefined}
			onChange={(on) => change((g) => withSearch(g, end, { seconds: on ? 60 : undefined }))}
		/>
		<ClockInputs
			seconds={now?.seconds ?? 0}
			disabled={now?.seconds === undefined}
			onChange={(seconds) => change((g) => withSearch(g, end, { seconds }))}
		/>
	</div>
{/snippet}

<DealingPiece
	{designer}
	setup={game.setup}
	{game}
	least={askLeast(game)}
	most={MOST_PLAYERS}
	onPlayers={(min, max) => change((g) => withAskPlayers(g, min, max))}
	fixed={game.types.find((r) => r.rest)?.id}
	onCounts={game.setup.counts &&
		((counts) => change((g) => ({ ...g, setup: { ...g.setup, counts } })))}
/>
<RoundScreens {designer} screens={roundOf({ kind: 'ask', game }).screens}>
	{#snippet card()}
		{#if role}
			<AskCard
				rules={game}
				card={{
					role: role.id,
					...(role.card === 'word' ? { word: listOf(game.word.list).words[0] } : {}),
					...(side?.informed ? { with: [0] } : {})
				}}
				players={[other]}
			/>
		{/if}
	{/snippet}
	{#snippet settings(screen)}
		{#if screen === 'cards'}
			<ListChoice
				value={game.word.list}
				onChange={(list) => change((g) => ({ ...g, word: list === undefined ? {} : { list } }))}
			/>
			{#if role}
				<Select
					label={t('round-designer.card')}
					value={role.id}
					options={roleChoices(game)}
					onChange={(id) => (chosen = id)}
					testid="round-card"
				/>
				<Select
					label={t('round-designer.ask.cardShows')}
					value={role.card}
					options={shows}
					disabled={!canChangeCard(game, role)}
					onChange={(card) => change((g) => withAskCard(g, role.id, card))}
					testid="round-card-shows"
				/>
				<Toggle
					label={t('round-designer.ask.neverAnswers')}
					checked={!!role.neverAnswers}
					disabled={!!role.rest || !questions.answerer.hasRole}
					onChange={(on) => change((g) => withNeverAnswers(g, role.id, on))}
				/>
				{#if side}
					<Toggle
						label={t('round-designer.ask.informed', { team: side.name })}
						checked={!!side.informed}
						disabled={!canBeInformed(game, side.id)}
						onChange={(on) => change((g) => withInformed(g, side.id, on))}
					/>
				{/if}
			{/if}
		{:else if screen === 'questions'}
			<TextField
				label={t('round-designer.ask.answerer')}
				value={questions.answerer.one}
				oninput={(one) => change((g) => withAnswerer(g, { one }))}
				testid="round-answerer"
			/>
			<Toggle
				label={t('round-designer.ask.hasRole')}
				checked={!!questions.answerer.hasRole}
				onChange={(on) => change((g) => withAnswerer(g, { hasRole: on || undefined }))}
			/>
			<div class="wide">
				<ClockInputs
					seconds={questions.seconds}
					onChange={(seconds) => change((g) => withAskSeconds(g, seconds))}
				/>
			</div>
			<Select
				label={t('round-designer.ask.answersAre')}
				value={questions.answers ? 'counted' : 'aloud'}
				options={[
					{ value: 'aloud', label: t('round-designer.ask.answersAloud') },
					{ value: 'counted', label: t('round-designer.ask.answersCounted') }
				]}
				onChange={(way) => change((g) => withAnswers(g, way === 'counted'))}
				testid="round-answers"
			/>
			{#each COUNTED as answer (answer)}
				<NumberSelect
					label={t(`round-designer.ask.${answer}`)}
					min={answer === 'yesNo' ? 1 : 0}
					max={ANSWERS_MOST}
					value={questions.answers?.[answer] ?? (answer === 'yesNo' ? 1 : 0)}
					disabled={!questions.answers}
					onchange={(n) => change((g) => withAnswerCount(g, answer, n))}
					testid="round-{answer}"
				/>
			{/each}
		{:else if screen === 'found'}
			{@render search('found')}
			<Toggle
				label={t('round-designer.ask.finder')}
				checked={!!ending.found.finder}
				disabled={!canVoteFinder(game)}
				onChange={(on) => change((g) => withFinder(g, on))}
			/>
		{:else}
			<Select
				label={t('round-designer.ask.whenMissed')}
				value={ending.missed ? 'sought' : 'lose'}
				options={[
					{ value: 'lose', label: t('round-designer.ask.everyoneLoses') },
					{ value: 'sought', label: t('round-designer.ask.someoneSought') }
				]}
				onChange={(way) => change((g) => withMissed(g, way === 'sought'))}
				testid="round-missed"
			/>
			{@render search('missed')}
		{/if}
	{/snippet}
</RoundScreens>

<style>
	.wide {
		grid-column: 1 / -1;
		display: grid;
		gap: var(--space-2);
	}
</style>
