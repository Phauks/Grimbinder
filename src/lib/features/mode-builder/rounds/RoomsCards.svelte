<script lang="ts">
	import type { RoomsCard } from '#lib/core/two-rooms/rules.ts';
	import {
		canChangeTeam,
		canDeal,
		canRemoveCard,
		roomsDraft,
		withCardTeam,
		withCardText,
		withDealt,
		withNewRoomsCard,
		withoutCard,
		withWins
	} from '#lib/core/two-rooms/edit.ts';
	import { cardOf, isDecider } from '#lib/core/two-rooms/rules.ts';
	import CardFace from '#lib/features/two-rooms/CardFace.svelte';
	import { cardName } from '#lib/features/two-rooms/rooms-text.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import type { Designer } from '../designer.svelte.ts';
	import SlotTrack from '../table/SlotTrack.svelte';
	import SpacePanel from '../table/SpacePanel.svelte';
	import { teamChoices } from '../table/table-fields.ts';
	import { changeRooms } from './round-games.ts';

	/** The cards of a game of two rooms, as players hold them: tap one for what is on it. */
	let { designer }: { designer: Designer } = $props();

	const NAME_MOST = 60;
	const GOAL_MOST = 120;
	const PATH = 'game.types';
	const DEALT = ['rest', 'odd', 'added'] as const;
	const WINS = ['predicts', 'with', 'away'] as const;
	type Dealt = (typeof DEALT)[number];
	type Wins = (typeof WINS)[number];

	const game = $derived(roomsDraft(designer.gameParts));
	const change = (to: Parameters<typeof changeRooms>[1]) => changeRooms(designer, to);

	let chosen = $state(0);
	const at = $derived(Math.min(chosen, game.types.length - 1));
	const card = $derived(game.types[at]);

	const dealtOf = (value: Dealt) => (value === 'added' ? undefined : value);
	const winsOf = ({ wins }: RoomsCard): Wins | undefined => WINS.find((way) => wins && way in wins);
	/** The card another wins with or away from; the one who stays apart when it has none yet. */
	const whomOf = ({ wins }: RoomsCard): string =>
		(wins && 'with' in wins && wins.with) ||
		(wins && 'away' in wins && wins.away) ||
		game.rooms.meet.hide;
	function setWins(id: string, way: Wins, whom: string) {
		const wins =
			way === 'predicts'
				? { predicts: true as const }
				: way === 'with'
					? { with: whom }
					: { away: whom };
		change((g) => withWins(g, id, wins));
	}

	let name = $state('');
	function add() {
		if (!name.trim()) return;
		chosen = game.types.length;
		change((g) => withNewRoomsCard(g, name.trim()));
		name = '';
	}
</script>

<BuilderRow
	label={t('rooms-designer.held')}
	name="types"
	path={PATH}
	wide
	onGuide={() => designer.guideTo(PATH)}
>
	<div class="cards">
		<SlotTrack
			title={t('rooms-designer.cardCount', { count: game.types.length })}
			count={game.types.length}
			picked={at}
			onPick={(i) => (chosen = i)}
			shape="tokens"
			testid="rooms-cards"
		>
			{#snippet slot(i)}
				{@const held = game.types[i]}
				{#if held}<CardFace rules={game} card={held.id} team={held.alignment} small />{/if}
			{/snippet}
		</SlotTrack>
		{#if card}
			{@const { id } = card}
			{@const decides = isDecider(game, id)}
			{@const way = winsOf(card)}
			<SpacePanel title={card.one}>
				<div class="fields" data-path="{PATH}[{at}]">
					{#each ['one', 'many'] as const as key (key)}
						<TextField
							label={t(key === 'one' ? 'rooms-designer.name' : 'rooms-designer.many')}
							value={card[key]}
							maxlength={NAME_MOST}
							oninput={(text) => change((g) => withCardText(g, id, key, text))}
							testid="card-{key}"
						/>
					{/each}
					<Select
						label={t('rooms-designer.team')}
						value={card.alignment}
						options={teamChoices(game)}
						disabled={!canChangeTeam(game, id)}
						onChange={(team) => change((g) => withCardTeam(g, id, team))}
						testid="card-team"
					/>
					<Select
						label={t('rooms-designer.dealt')}
						value={decides ? 'always' : (card.dealt ?? 'added')}
						options={decides
							? [{ value: 'always', label: t('rooms-designer.dealt.always') }]
							: DEALT.filter(
									(value) => card.dealt === dealtOf(value) || canDeal(game, id, dealtOf(value))
								).map((value) => ({ value, label: t(`rooms-designer.dealt.${value}`) }))}
						disabled={decides}
						onChange={(value) => change((g) => withDealt(g, id, dealtOf(value as Dealt)))}
						testid="card-dealt"
					/>
					<div class="wide">
						<TextField
							label={t('rooms-designer.goal')}
							value={card.ability}
							maxlength={GOAL_MOST}
							oninput={(text) => change((g) => withCardText(g, id, 'ability', text))}
							testid="card-goal"
						/>
					</div>
					<Select
						label={t('rooms-designer.wins')}
						value={way ?? 'side'}
						options={way
							? WINS.map((value) => ({ value, label: t(`rooms-designer.wins.${value}`) }))
							: [{ value: 'side', label: t('rooms-designer.wins.side') }]}
						disabled={!way}
						onChange={(value) => setWins(id, value as Wins, whomOf(card))}
						testid="card-wins"
					/>
					<Select
						label={t('rooms-designer.whom')}
						value={way === 'with' || way === 'away' ? whomOf(card) : 'none'}
						options={way === 'with' || way === 'away'
							? [game.rooms.meet.hide, game.rooms.meet.seek].map((value) => ({
									value,
									label: cardOf(game, value) ? cardName(game, value) : value
								}))
							: [{ value: 'none', label: t('common.none') }]}
						disabled={way !== 'with' && way !== 'away'}
						onChange={(whom) => way && setWins(id, way, whom)}
						testid="card-whom"
					/>
					<DeleteButton
						label={t('rooms-designer.removeCard')}
						disabled={!canRemoveCard(game, id)}
						onclick={() => change((g) => withoutCard(g, id))}
					/>
				</div>
			</SpacePanel>
		{/if}
		<div class="add">
			<TextField
				label={t('rooms-designer.newCard')}
				bind:value={name}
				maxlength={NAME_MOST}
				oncommit={add}
				testid="new-card"
			/>
			<Button
				icon="add"
				disabled={!name.trim()}
				aria-label={t('table-designer.addTo', { list: t('rooms-designer.newCard') })}
				onclick={add}
			>
				{t('table-designer.add')}
			</Button>
		</div>
	</div>
</BuilderRow>

<style>
	.cards {
		display: grid;
		gap: var(--space-3);
	}
	.fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr));
		align-items: end;
		gap: var(--space-3);
	}
	.wide {
		grid-column: 1 / -1;
	}
	.add {
		display: grid;
		grid-template-columns: minmax(0, 24rem) auto;
		justify-content: start;
		align-items: end;
		gap: var(--space-2);
	}
</style>
