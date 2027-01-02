<script lang="ts">
	import { teamUsed, withoutRole, withPlayers } from '#lib/core/elections/edit.ts';
	import { ELECTION_GUIDE } from '#lib/core/modes/format-guide.ts';
	import { newId } from '#lib/core/modes/table-edit.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BuilderField from '../BuilderField.svelte';
	import BuilderTable from '../BuilderTable.svelte';
	import type { PieceProps } from '../designer-pieces.ts';
	import DealingPiece from '../dealing/DealingPiece.svelte';
	import EntryList from '../table/EntryList.svelte';
	import { fieldAt, fieldsAt, roleChoices, teamChoices } from '../table/table-fields.ts';
	import TeamsPiece from '../table/TeamsPiece.svelte';
	import QuestsPiece from './QuestsPiece.svelte';
	import TracksPiece from './TracksPiece.svelte';
	import WinsPiece from './WinsPiece.svelte';

	/** One section of a game of elections (`election-sections.ts`), as a card. */
	let { designer, section }: PieceProps = $props();

	/** As many as a room plays (`read-election.ts`). */
	const MOST_PLAYERS = 20;

	const game = $derived(designer.electionParts);
	/** The powers' pictures are for a game with a deck. */
	const POWER_PICTURES = ['investigate', 'specialElection', 'peek', 'execute'];
	const pictures = $derived(
		fieldsAt(ELECTION_GUIDE, 'game.election.pictures').filter(
			({ name }) => !game.election.quests || !POWER_PICTURES.includes(name)
		)
	);
	const pictured = $derived(
		(game.election.pictures ?? {}) as Readonly<Record<string, string | undefined>>
	);
	/** One picture; taken out with the last of them, the group goes too. */
	function setPicture(name: string, value: unknown) {
		const next = { ...pictured, [name]: typeof value === 'string' ? value : undefined };
		if (next[name] === undefined) delete next[name];
		designer.set(['game', 'election', 'pictures'], Object.keys(next).length ? next : undefined);
	}
	const words = $derived(game.election.words as Readonly<Record<string, unknown>>);
</script>

<BuilderTable path={section.id} testid="election-section">
	{#snippet head()}{section.label}{/snippet}
	{#if section.id === 'game.alignments'}
		<TeamsPiece
			{designer}
			teams={game.alignments}
			used={(id) => teamUsed(game, id)}
			onChange={(change) =>
				designer.changeElection((g) => ({ ...g, alignments: change(g.alignments) }))}
		/>
	{:else if section.id === 'game.types'}
		<EntryList
			{designer}
			path="game.types"
			entries={game.types.map(({ id, one }) => ({
				id,
				label: one || id,
				locked: game.types.length < 2
			}))}
			fields={['one', 'many', 'alignment', 'image', 'sees', 'seesAs', 'seesUpTo']}
			choices={{ alignment: teamChoices(game), sees: roleChoices(game) }}
			onRemove={(id) => designer.changeElection((g) => withoutRole(g, id))}
			add={{
				label: t('table-designer.newRole'),
				run: (name) =>
					designer.changeElection((g) => ({
						...g,
						types: [
							...g.types,
							{
								id: newId(name, g.types),
								one: name,
								many: name,
								alignment: g.alignments[0]?.id ?? ''
							}
						]
					}))
			}}
		/>
	{:else if section.id === 'game.setup'}
		<DealingPiece
			{designer}
			setup={game.setup}
			{game}
			least={2}
			most={MOST_PLAYERS}
			onPlayers={(min, max) => designer.changeElection((g) => withPlayers(g, min, max))}
			onCounts={(counts) =>
				designer.changeElection((g) => ({ ...g, setup: { ...g.setup, counts } }))}
		/>
	{:else if section.id === 'game.election'}
		{#each fieldsAt(ELECTION_GUIDE, 'game.election.words') as field (field.name)}
			<BuilderField
				{field}
				parent="words"
				path="game.election.words.{field.name}"
				value={words[field.name]}
				onChange={(v) => designer.set(['game', 'election', 'words', field.name], v)}
			/>
		{/each}
		{#each ['failLimit', 'leaderLimitAbove'] as const as name (name)}
			<BuilderField
				field={fieldAt(ELECTION_GUIDE, 'game.election', name)}
				parent="election"
				path="game.election.{name}"
				value={game.election[name]}
				onChange={(v) => designer.set(['game', 'election', name], v)}
			/>
		{/each}
		{#each pictures as field (field.name)}
			<BuilderField
				{field}
				parent="pictures"
				path="game.election.pictures.{field.name}"
				value={pictured[field.name]}
				onChange={(v) => setPicture(field.name, v)}
			/>
		{/each}
	{:else if section.id === 'game.wins'}
		<WinsPiece {designer} />
	{:else if game.election.quests}
		<QuestsPiece {designer} quests={game.election.quests} />
	{:else if game.election.policies}
		<TracksPiece {designer} policies={game.election.policies} />
	{/if}
</BuilderTable>
