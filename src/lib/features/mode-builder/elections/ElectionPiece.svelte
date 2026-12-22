<script lang="ts">
	import { newId, teamUsed, withoutRole } from '#lib/core/elections/edit.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BuilderField from '../BuilderField.svelte';
	import BuilderTable from '../BuilderTable.svelte';
	import type { PieceProps } from '../designer-pieces.ts';
	import DealingPiece from './DealingPiece.svelte';
	import { fieldAt, fieldsAt, roleChoices, teamChoices } from './election-sections.ts';
	import EntryList from './EntryList.svelte';
	import QuestsPiece from './QuestsPiece.svelte';
	import TracksPiece from './TracksPiece.svelte';
	import WinsPiece from './WinsPiece.svelte';

	/** One section of a game of elections (`election-sections.ts`), as a card. */
	let { designer, section }: PieceProps = $props();

	const game = $derived(designer.electionParts);
	const words = $derived(game.election.words as Readonly<Record<string, unknown>>);
</script>

<BuilderTable path={section.id} testid="election-section">
	{#snippet head()}{section.label}{/snippet}
	{#if section.id === 'game.alignments'}
		<EntryList
			{designer}
			path="game.alignments"
			entries={game.alignments.map(({ id, name }) => ({
				id,
				label: name || id,
				locked: teamUsed(game, id)
			}))}
			fields={['name', 'colour']}
			onRemove={(id) =>
				designer.changeElection((g) => ({
					...g,
					alignments: g.alignments.filter((team) => team.id !== id)
				}))}
			add={{
				label: t('election-designer.newTeam'),
				run: (name) =>
					designer.changeElection((g) => ({
						...g,
						alignments: [...g.alignments, { id: newId(name, g.alignments), name }]
					}))
			}}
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
			fields={['one', 'many', 'alignment', 'sees', 'seesAs', 'seesUpTo']}
			choices={{ alignment: teamChoices(game), sees: roleChoices(game) }}
			onRemove={(id) => designer.changeElection((g) => withoutRole(g, id))}
			add={{
				label: t('election-designer.newRole'),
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
		<DealingPiece {designer} />
	{:else if section.id === 'game.election'}
		{#each fieldsAt('game.election.words') as field (field.name)}
			<BuilderField
				{field}
				parent="words"
				path="game.election.words.{field.name}"
				value={words[field.name]}
				onChange={(v) => designer.set(['game', 'election', 'words', field.name], v)}
				onGuide={() =>
					designer.guide({ section: 'election', field: `game.election.words.${field.name}` })}
			/>
		{/each}
		{#each ['failLimit', 'leaderLimitAbove'] as const as name (name)}
			<BuilderField
				field={fieldAt('game.election', name)}
				parent="election"
				path="game.election.{name}"
				value={game.election[name]}
				onChange={(v) => designer.set(['game', 'election', name], v)}
				onGuide={() => designer.guide({ section: 'election', field: `game.election.${name}` })}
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
