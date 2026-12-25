<script lang="ts">
	import {
		canAddRole,
		isNeeded,
		teamUsed,
		withNewRole,
		withoutRole
	} from '#lib/core/word-games/edit.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BuilderTable from '../BuilderTable.svelte';
	import type { PieceProps } from '../designer-pieces.ts';
	import EntryList from '../table/EntryList.svelte';
	import { teamChoices } from '../table/table-fields.ts';
	import TeamsPiece from '../table/TeamsPiece.svelte';
	import CardsPiece from './CardsPiece.svelte';
	import RoundPiece from './RoundPiece.svelte';
	import VotePiece from './VotePiece.svelte';

	/** One section of a secret word game (`word-sections.ts`), as a card. */
	let { designer, section }: PieceProps = $props();

	const game = $derived(designer.wordParts);
</script>

<BuilderTable path={section.id} testid="word-section">
	{#snippet head()}{section.label}{/snippet}
	{#if section.id === 'game.alignments'}
		<TeamsPiece
			{designer}
			teams={game.alignments}
			used={(id) => teamUsed(game, id)}
			onChange={(change) =>
				designer.changeWord((g) => ({ ...g, alignments: change(g.alignments) }))}
		/>
	{:else if section.id === 'game.types'}
		<EntryList
			{designer}
			path="game.types"
			entries={game.types.map((role) => ({
				id: role.id,
				label: role.one || role.id,
				locked: isNeeded(game, role)
			}))}
			fields={['one', 'many', 'alignment', 'called', 'line']}
			choices={{ alignment: teamChoices(game) }}
			onRemove={(id) => designer.changeWord((g) => withoutRole(g, id))}
			add={{
				label: t('table-designer.newRole'),
				run: (name) => designer.changeWord((g) => withNewRole(g, name)),
				stopped: canAddRole(game) ? undefined : t('word-designer.oneRole')
			}}
		/>
	{:else if section.id === 'game.cards'}
		<CardsPiece {designer} />
	{:else if section.id === 'game.vote'}
		<VotePiece {designer} />
	{:else}
		<RoundPiece {designer} part={section.id === 'game.word' ? 'word' : 'clues'} />
	{/if}
</BuilderTable>
