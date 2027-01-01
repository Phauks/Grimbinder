<script lang="ts">
	import {
		askDraft,
		askTeamUsed,
		isAskNeeded,
		withNewAskRole,
		withoutAskRole
	} from '#lib/core/word-games/ask-edit.ts';
	import { bluffDraft } from '#lib/core/word-games/bluff-edit.ts';
	import { roomsDraft, roomsTeamUsed } from '#lib/core/two-rooms/edit.ts';
	import { placeDraft, placeTeamUsed } from '#lib/core/word-games/place-edit.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BuilderTable from '../BuilderTable.svelte';
	import type { PieceProps } from '../designer-pieces.ts';
	import EntryList from '../table/EntryList.svelte';
	import { teamChoices } from '../table/table-fields.ts';
	import TeamsPiece from '../table/TeamsPiece.svelte';
	import AskRound from './AskRound.svelte';
	import BluffRound from './BluffRound.svelte';
	import PlaceRound from './PlaceRound.svelte';
	import PlacesPiece from './PlacesPiece.svelte';
	import QuickRound from './QuickRound.svelte';
	import RoomsCards from './RoomsCards.svelte';
	import RoomsRound from './RoomsRound.svelte';
	import TrickCards from './TrickCards.svelte';
	import TrickDeck from './TrickDeck.svelte';
	import TrickRound from './TrickRound.svelte';
	import { changeAsk, changePlace, changeRooms } from './round-games.ts';

	/** One section of a game played a round at a time (`round-sections.ts`), as a card. */
	let { designer, section }: PieceProps = $props();

	const kind = $derived(designer.tableKind?.id);
	const ask = $derived(askDraft(designer.gameParts));
	const rooms = $derived(roomsDraft(designer.gameParts));
	const place = $derived(placeDraft(designer.gameParts));
	/** The two roles of a game that has one odd player out: neither can go, nor a third join. */
	const pair = $derived(kind === 'place' ? place.types : bluffDraft(designer.gameParts).types);
</script>

<BuilderTable path={section.id} testid="round-section">
	{#snippet head()}{section.label}{/snippet}
	{#if section.id === 'game.alignments' && kind === 'ask'}
		<TeamsPiece
			{designer}
			teams={ask.alignments}
			fields={['name', 'colour', 'winLine']}
			used={(id) => askTeamUsed(ask, id)}
			onChange={(change) =>
				changeAsk(designer, (g) => ({
					...g,
					// A new team's line is written with it (`changeAsk`).
					alignments: change(g.alignments).map((team) => ({ winLine: '', ...team }))
				}))}
		/>
	{:else if section.id === 'game.alignments' && kind === 'rooms'}
		<TeamsPiece
			{designer}
			teams={rooms.alignments}
			fields={['name', 'colour', 'winLine']}
			used={(id) => roomsTeamUsed(rooms, id)}
			onChange={(change) =>
				changeRooms(designer, (g) => ({ ...g, alignments: change(g.alignments) }))}
		/>
	{:else if section.id === 'game.alignments'}
		<TeamsPiece
			{designer}
			teams={place.alignments}
			used={(id) => placeTeamUsed(place, id)}
			onChange={(change) =>
				changePlace(designer, (g) => ({ ...g, alignments: change(g.alignments) }))}
		/>
	{:else if section.id === 'game.types' && kind === 'ask'}
		<EntryList
			{designer}
			path="game.types"
			entries={ask.types.map((role) => ({
				id: role.id,
				label: role.one || role.id,
				locked: isAskNeeded(ask, role)
			}))}
			fields={['one', 'many', 'alignment', 'called']}
			choices={{ alignment: teamChoices(ask) }}
			onRemove={(id) => changeAsk(designer, (g) => withoutAskRole(g, id))}
			add={{
				label: t('table-designer.newRole'),
				run: (name) => changeAsk(designer, (g) => withNewAskRole(g, name))
			}}
		/>
	{:else if section.id === 'game.types' && kind === 'rooms'}
		<RoomsCards {designer} />
	{:else if section.id === 'game.types'}
		<EntryList
			{designer}
			path="game.types"
			entries={pair.map((role) => ({ id: role.id, label: role.one || role.id, locked: true }))}
			fields={['one', 'many', 'called']}
			onRemove={() => {}}
		/>
	{:else if section.id === 'game.places'}
		<PlacesPiece {designer} />
	{:else if section.id === 'game.deck'}
		<TrickDeck {designer} />
	{:else if section.id === 'game.twists'}
		<TrickCards {designer} of="twists" />
	{:else if section.id === 'game.powers'}
		<TrickCards {designer} of="powers" />
	{:else if kind === 'trick'}
		<TrickRound {designer} />
	{:else if kind === 'ask'}
		<AskRound {designer} />
	{:else if kind === 'place'}
		<PlaceRound {designer} />
	{:else if kind === 'quick'}
		<QuickRound {designer} />
	{:else if kind === 'rooms'}
		<RoomsRound {designer} />
	{:else}
		<BluffRound {designer} />
	{/if}
</BuilderTable>
