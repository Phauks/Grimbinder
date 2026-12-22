<script lang="ts">
	import { ELECTION_GAMES } from '#lib/core/elections/rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import { BOARD, type Designer } from '../designer.svelte.ts';

	/**
	 * How a game of one's own is played: on the board, day and night, or by elections the app
	 * runs, starting from one of its own. Changing it back finds the parts as they were.
	 */
	let { designer }: { designer: Designer } = $props();

	const ABOUT = {
		board: 'election-designer.played.boardAbout',
		election: 'election-designer.played.electionAbout'
	} as const;
	const options = [
		{ value: 'board' as const, label: t('election-designer.played.board') },
		{ value: 'election' as const, label: t('election-designer.played.election') }
	];
</script>

<BuilderRow
	label={t('election-designer.played')}
	name="game"
	path="game"
	wide
	onGuide={() => designer.guide({ section: 'election' })}
>
	<ChoiceGroup
		label={t('election-designer.played')}
		hideLabel
		value={designer.election ? 'election' : 'board'}
		{options}
		onChange={(way) => designer.playAs(way === 'board' ? BOARD : designer.lastElection)}
		testid="designer-played"
	>
		{#snippet item(option)}
			<span class="way">
				<b>{option.label}</b>
				<small>{t(ABOUT[option.value as keyof typeof ABOUT])}</small>
			</span>
		{/snippet}
	</ChoiceGroup>
</BuilderRow>
<!-- In place but off for a game on the board, so choosing Elections moves nothing here. -->
<BuilderRow label={t('election-designer.startFrom')} labelId="election-start">
	<Select
		label={t('election-designer.startFrom')}
		labelledBy="election-start"
		value={designer.election ? designer.playedAs : undefined}
		placeholder={t('common.none')}
		options={ELECTION_GAMES.map((game) => ({ value: game.id, label: game.name }))}
		disabled={!designer.election}
		onChange={(id) => designer.playAs(id)}
		testid="election-start"
	/>
</BuilderRow>

<style>
	.way {
		display: grid;
		gap: var(--space-1);
		text-align: start;
	}
	small {
		opacity: 0.8;
	}
</style>
