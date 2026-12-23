<script lang="ts">
	import {
		canVoteOnce,
		teamsRead,
		withPoint,
		withPoints,
		withUntil
	} from '#lib/core/word-games/edit.ts';
	import { fieldLabel } from '#lib/features/modes/labels.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import type { Designer } from '../designer.svelte.ts';

	/**
	 * The vote after the clues, what a round scores each player, and what the table reads when a
	 * side wins. One vote finds one role, so a game with more keeps voting until a side has won.
	 */
	let { designer }: { designer: Designer } = $props();

	const PATH = 'game.vote';
	const SCORES = ['escaped', 'guessed', 'caught'] as const;
	const POINTS_MOST = 10;
	const GOAL_MOST = 50;

	const game = $derived(designer.wordParts);
	const { points, until } = $derived(game.vote);
	const read = $derived(teamsRead(game));
</script>

<BuilderRow
	label={fieldLabel('vote', 'until')}
	name="until"
	path="{PATH}.until"
	wide
	onGuide={() => designer.guideTo(`${PATH}.until`)}
>
	<Select
		label={fieldLabel('vote', 'until')}
		hideLabel
		value={until}
		options={[
			{ value: 'once', label: t('word-designer.until.once'), disabled: !canVoteOnce(game) },
			{ value: 'won', label: t('word-designer.until.won') }
		]}
		onChange={(value) => designer.changeWord((g) => withUntil(g, value))}
		testid="word-until"
	/>
</BuilderRow>
<BuilderRow
	label={fieldLabel('vote', 'points')}
	name="points"
	path="{PATH}.points"
	wide
	onGuide={() => designer.guideTo(`${PATH}.points`)}
>
	<div class="points">
		<Toggle
			label={t('word-designer.keepPoints')}
			checked={!!points}
			disabled={until === 'won'}
			onChange={(on) => designer.changeWord((g) => withPoints(g, on))}
		/>
		<div class="fields">
			{#each SCORES as score (score)}
				<NumberSelect
					label={fieldLabel('points', score)}
					min={1}
					max={POINTS_MOST}
					value={points?.[score] ?? 1}
					disabled={!points}
					onchange={(n) => designer.changeWord((g) => withPoint(g, score, n))}
					testid="word-{score}"
				/>
			{/each}
			<NumberSelect
				label={fieldLabel('points', 'goal')}
				max={GOAL_MOST}
				value={points?.goal ?? 0}
				disabled={!points}
				format={(n) => (n ? String(n) : t('word-designer.neverEnds'))}
				onchange={(n) => designer.changeWord((g) => withPoint(g, 'goal', n || undefined))}
				testid="word-goal"
			/>
		</div>
	</div>
</BuilderRow>
{#each game.alignments as { id, name, winLine }, i (id)}
	<BuilderRow
		label={t('word-designer.reads', { team: name || id })}
		name="winLine"
		path="game.alignments[{i}].winLine"
		onGuide={() => designer.guideTo('game.alignments.winLine')}
	>
		<TextField
			label={t('word-designer.reads', { team: name || id })}
			hideLabel
			value={winLine ?? ''}
			placeholder={t('common.none')}
			disabled={!read.includes(id)}
			oninput={(line) => designer.set(['game', 'alignments', i, 'winLine'], line || undefined)}
		/>
	</BuilderRow>
{/each}

<style>
	.points {
		display: grid;
		gap: var(--space-3);
	}
	.fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 9.5rem), 1fr));
		align-items: end;
		gap: var(--space-3);
	}
</style>
