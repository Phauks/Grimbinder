<script lang="ts">
	import type { AskParts } from '#lib/core/data/ruleset/read-ask.ts';
	import type { ElectionRules } from '#lib/core/data/ruleset/read-election.ts';
	import type { NightRules } from '#lib/core/data/ruleset/read-night.ts';
	import type { PlaceParts } from '#lib/core/data/ruleset/read-place.ts';
	import { suitOf, wholeDeck, type TrickRules } from '#lib/core/data/ruleset/read-trick.ts';
	import type { RoomsParts } from '#lib/core/data/ruleset/read-rooms.ts';
	import type { WordRules } from '#lib/core/data/ruleset/read-word.ts';
	import { tableKindOf } from '#lib/core/data/ruleset/table-kinds.ts';
	import { teamTone } from '#lib/core/data/character-type.ts';
	import { cardsOf, questsAt } from '#lib/core/elections/rules.ts';
	import { tableFileRules } from '#lib/core/modes/games.ts';
	import type { TableFile } from '#lib/core/modes/types.ts';
	import ElectionCard from '#lib/features/elections/ElectionCard.svelte';
	import ElectionTracks from '#lib/features/elections/ElectionTracks.svelte';
	import RoleCard from '#lib/features/one-night/RoleCard.svelte';
	import RoomsCardFace from '#lib/features/two-rooms/CardFace.svelte';
	import AskCard from '#lib/features/word-games/AskCard.svelte';
	import PlayingCard from '#lib/features/trick-games/PlayingCard.svelte';
	import CardFace from '#lib/features/word-games/CardFace.svelte';
	import PlaceCard from '#lib/features/word-games/PlaceCard.svelte';
	import WordCard from '#lib/features/word-games/WordCard.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { formatClock } from '#lib/core/rules/day/day-timer.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { PLAYERS, sampleWords } from './sample.ts';
	import SketchCloseUp from './SketchCloseUp.svelte';

	/** A game the app runs itself, on one player's turn: the card in their hand, or the table's. */
	let { file }: { file: TableFile } = $props();

	const kind = $derived(tableKindOf(file.game));
	const rules = $derived(tableFileRules(file));
	const words = $derived(
		sampleWords(
			(file.game as { word?: { list?: string }; words?: { list?: string } }).word?.list ??
				(file.game as { words?: { list?: string } }).words?.list
		)
	);

	/** Two of one side's cards and one of the other's: a choice worth making. */
	function hand(election: ElectionRules): string[] {
		const cards = cardsOf(election).toSorted(
			(a, b) =>
				Number(teamTone(b.alignment, election) === 'evil') -
				Number(teamTone(a.alignment, election) === 'evil')
		);
		const [bad, fair = bad] = cards.map((card) => card.id);
		return [bad, bad, fair];
	}
	/** The first quest won, the second lost, the rest to come. */
	function quests(election: ElectionRules) {
		const results = cardsOf(election).map((card) => card.id);
		const players = Math.max(election.setup.min, 7);
		return questsAt(election, Math.min(players, election.setup.max)).map((quest, i) =>
			i < 2 && results[i] ? { ...quest, result: results[i] } : quest
		);
	}
	/** The highest card of each of its first suits, fanned as in a hand. */
	const highest = (tricks: TrickRules) =>
		wholeDeck(tricks)
			.filter((card, i, all) => suitOf(all[i + 1] ?? '') !== suitOf(card))
			.slice(0, 5);
	/** The role with the most to do. */
	const busiest = (night: NightRules) =>
		night.types.toSorted((a, b) => (b.ability?.length ?? 0) - (a.ability?.length ?? 0))[0].id;
</script>

{#if kind === 'election'}
	{@const election = rules as ElectionRules}
	{#if election.election.policies}
		<div class="turn">
			<p>{t('elections.discard', { partner: election.election.words.partner })}</p>
			<div class="hand">
				{#each hand(election) as card, i (i)}<span class:chosen={i === 0}
						><ElectionCard rules={election} {card} /></span
					>{/each}
			</div>
		</div>
	{:else}
		<div class="tracks">
			<ElectionTracks
				rules={election}
				table={{ quests: quests(election), enacted: {}, failed: 1, deck: 0, discard: 0 }}
				players={election.setup.min}
			/>
		</div>
	{/if}
{:else if kind === 'one-night'}
	{@const night = rules as NightRules}
	<div class="role"><RoleCard rules={night} role={busiest(night)} /></div>
{:else if kind === 'word' && (rules as WordRules).clues.by === 'draw'}
	<SketchCloseUp />
{:else if kind === 'word' && (rules as WordRules).types.some((type) => type.card === 'near')}
	<div class="cards two">
		<CardFace><WordCard word={words.word} category={PLAYERS[0]} /></CardFace>
		<CardFace><WordCard word={words.near} category={PLAYERS[1]} /></CardFace>
	</div>
{:else if kind === 'word'}
	<div class="cards">
		<CardFace><WordCard word={words.word} category={words.list} /></CardFace>
	</div>
{:else if kind === 'ask'}
	{@const ask = rules as unknown as AskParts}
	{@const role = ask.types.find((type) => type.card === 'word')?.id}
	<div class="cards">
		<CardFace><AskCard rules={ask} card={{ role, word: words.word }} players={PLAYERS} /></CardFace>
	</div>
{:else if kind === 'place'}
	{@const place = rules as unknown as PlaceParts}
	{@const [at] = place.places}
	<div class="cards two">
		<CardFace
			><PlaceCard
				rules={place}
				card={{ odd: false, place: at.name, role: at.roles?.[0] }}
			/></CardFace
		>
		<CardFace><PlaceCard rules={place} card={{ odd: true }} /></CardFace>
	</div>
{:else if kind === 'rooms'}
	{@const rooms = rules as unknown as RoomsParts}
	<div class="cards two">
		{#each [rooms.rooms.meet.hide, rooms.rooms.meet.seek] as card (card)}<RoomsCardFace
				rules={rooms}
				{card}
				team={rooms.types.find((type) => type.id === card)?.alignment ?? ''}
			/>{/each}
	</div>
{:else if kind === 'bluff'}
	<div class="turn">
		<p>{t('word-games.sampleQuestion')}</p>
		<ul>
			<li>{t('workshop.closeUp.fake.one')}<span>{PLAYERS[0]}</span></li>
			<li class="picked">{t('word-games.sampleAnswer')}<span>{PLAYERS[1]}</span></li>
			<li>{t('workshop.closeUp.fake.two')}<span>{PLAYERS[2]}</span></li>
		</ul>
	</div>
{:else if kind === 'trick'}
	{@const tricks = rules as TrickRules}
	<div class="fan">
		{#each highest(tricks) as card (card)}<span><PlayingCard rules={tricks} {card} /></span>{/each}
	</div>
{:else if kind === 'quick'}
	<div class="forehead">
		<span class="top"
			><span>{formatClock(42_000)}</span><span class="got"><Icon name="check" />5</span></span
		>
		<strong>{words.word}</strong>
	</div>
{/if}

<style>
	.turn,
	.tracks,
	.role {
		display: grid;
		align-content: center;
		gap: var(--space-3);
		box-sizing: border-box;
		height: 100%;
		padding: var(--space-3) var(--space-4);
		color: var(--on-surface);
	}
	/* Cards side by side, each over the last when there are many. */
	.fan {
		display: flex;
		align-items: center;
		justify-content: center;
		box-sizing: border-box;
		height: 100%;
		padding: var(--space-3) var(--space-4);
	}
	.fan span {
		flex: 0 1 5.5rem;
		min-width: 0;
		margin-inline: var(--space-1);
	}
	p {
		margin: 0;
		font-size: 1.15rem;
		text-align: center;
		text-wrap: balance;
	}
	.hand {
		display: flex;
		justify-content: center;
		gap: var(--space-3);
	}
	.hand span {
		flex: 0 1 6.5rem;
		border-radius: 8% / 5.7%;
	}
	.chosen {
		outline: 0.2rem solid var(--accent);
	}
	.role {
		zoom: 1.5;
	}
	.cards {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-4);
		height: 100%;
		--card-face: 13.2rem;
		--card-face-text: 1.15rem;
	}
	.two {
		--card-face: 11.6rem;
		--card-face-text: 1rem;
	}
	.two :global([data-testid='two-rooms-card']) {
		width: 10.5rem;
		height: 10.5rem;
	}
	ul {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: var(--space-2) var(--space-3);
		border: var(--control-border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		font-weight: 600;
	}
	li span {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
		font-weight: var(--text-weight);
	}
	.picked {
		border-color: var(--accent);
		box-shadow: var(--button-ring);
	}
	.forehead {
		position: relative;
		display: grid;
		place-items: center;
		height: 100%;
	}
	.forehead strong {
		font-size: 4.2rem;
	}
	.top {
		position: absolute;
		inset: var(--space-3) var(--space-4) auto;
		display: flex;
		justify-content: space-between;
		font-size: 1.3rem;
		font-variant-numeric: tabular-nums;
	}
	.got {
		display: flex;
		align-items: center;
		gap: var(--space-1);
	}
</style>
