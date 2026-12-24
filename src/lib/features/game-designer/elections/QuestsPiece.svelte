<script lang="ts">
	import { withMoreFails, withQuestSize, type Quests } from '#lib/core/elections/edit.ts';
	import { tableShown } from '#lib/core/modes/table-edit.ts';
	import { questsAt } from '#lib/core/elections/rules.ts';
	import { questsName } from '#lib/features/elections/election-words.ts';
	import { modeLabel } from '#lib/features/modes/labels.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import type { Designer } from '../designer.svelte.ts';
	import { teamChoices } from '../table/table-fields.ts';
	import EntryList from '../table/EntryList.svelte';
	import SlotTrack from '../table/SlotTrack.svelte';
	import SpacePanel from '../table/SpacePanel.svelte';

	/**
	 * The quests a team goes on, changed on the board as players see it: pick a number of
	 * players, tap a quest, and set how many go on it and how many fail cards sink it. Under
	 * them, the two cards a player may play.
	 */
	let { designer, quests }: { designer: Designer; quests: Quests } = $props();

	const PATH = 'game.election.quests';
	const FAILS_MOST = 5;

	const game = $derived(designer.electionParts);
	const { min, max } = $derived(game.setup);
	let chosen = $state<number>();
	const players = $derived(tableShown(game, chosen));
	const board = $derived(questsAt(game, players));
	let picked = $state(0);
	const at = $derived(Math.min(picked, Math.max(0, board.length - 1)));
	const quest = $derived(board[at]);
	const more = $derived(quests.moreFails);
	/** Only one quest may need more than one fail card. */
	const moreHere = $derived(more?.quest === at + 1);
</script>

<BuilderRow
	label={modeLabel('field', 'sizes')}
	name="sizes"
	path="{PATH}.sizes"
	wide
	onGuide={() => designer.guideTo(`${PATH}.sizes`)}
>
	<div class="board">
		<SlotTrack
			title={questsName(game)}
			count={board.length}
			picked={at}
			onPick={(i) => (picked = i)}
			shape="round"
			testid="election-quest-board"
		>
			{#snippet head()}
				<NumberSelect
					label={t('modes.designer.players')}
					hideLabel
					{min}
					{max}
					value={players}
					format={(count) => t('table-designer.players', { count })}
					onchange={(n) => (chosen = n)}
				/>
			{/snippet}
			{#snippet slot(i)}
				<span class="size">{board[i]?.size}</span>
				{#if (board[i]?.fails ?? 1) > 1}
					<small>{t('elections.failsNeeded', { count: board[i]!.fails })}</small>
				{/if}
			{/snippet}
		</SlotTrack>
		{#if quest}
			<SpacePanel title={t('election-designer.quest', { number: at + 1, count: players })}>
				<NumberSelect
					label={t('election-designer.teamSize')}
					min={1}
					max={players}
					value={quest.size}
					onchange={(n) => designer.changeElection((g) => withQuestSize(g, players, at, n))}
					testid="election-team-size"
				/>
				<div class="fails" data-path="{PATH}.moreFails">
					<NumberSelect
						label={t('election-designer.failsToSink')}
						min={1}
						max={FAILS_MOST}
						value={quest.fails}
						onchange={(fails) =>
							designer.changeElection((g) =>
								withMoreFails(
									g,
									fails > 1
										? {
												quest: at + 1,
												from: moreHere && more ? Math.min(more.from, players) : players,
												fails
											}
										: undefined
								)
							)}
						testid="election-fails-needed"
					/>
					<NumberSelect
						label={t('election-designer.failsFrom')}
						{min}
						{max}
						value={moreHere && more ? more.from : players}
						disabled={!moreHere}
						format={(count) => t('table-designer.players', { count })}
						onchange={(from) =>
							more && designer.changeElection((g) => withMoreFails(g, { ...more, from }))}
					/>
				</div>
			</SpacePanel>
		{/if}
	</div>
</BuilderRow>
<EntryList
	{designer}
	path="{PATH}.cards"
	entries={quests.cards.map((card) => ({ id: card.id, label: card.name || card.id, locked: true }))}
	fields={['name', 'alignment', 'playedBy', 'fails']}
	choices={{ alignment: teamChoices(game), playedBy: teamChoices(game) }}
	onRemove={() => {}}
/>

<style>
	.board {
		display: grid;
		gap: var(--space-3);
	}
	.size {
		font-size: 1.6em;
		font-weight: 600;
	}
	.fails {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}
</style>
