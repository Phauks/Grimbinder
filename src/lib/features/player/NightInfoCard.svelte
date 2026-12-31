<script lang="ts">
	import type { Character, CharacterId } from '#lib/core/data/index.ts';
	import type { PlayerName } from '#lib/core/data/index.ts';
	import { startsOn } from '#lib/features/reference/game-words.svelte.ts';
	import { FONT_IDS, type FontId } from '#lib/core/data/fonts.ts';
	import type { SeatId } from '#lib/core/model/index.ts';
	import type { NightInfoView } from '#lib/core/sync/room.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import CharacterToken from '#lib/features/characters/CharacterToken.svelte';
	import InfoTokenText from '#lib/features/info-tokens/InfoTokenText.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { fontVariables, loadFont } from '#lib/ui/fonts/catalogue.ts';
	import { showsMadeFont } from '#lib/ui/preferences.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import ReadAloudButton from '#lib/ui/primitives/ReadAloudButton.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import type { SeatPoint } from '#lib/ui/seating/seat-layout.ts';
	import BoardCard from './BoardCard.svelte';

	/**
	 * What the Storyteller gives this player for their night step, in the middle of their own
	 * board (Trevor's pick, 2026-12-23, "A: Middle of the board"; "I don't want full screen"): a
	 * question, answered by tapping seats, or info cards, until closed. Its corner names the
	 * character it comes from when the player may know it, else the Storyteller alone.
	 */
	interface Props {
		info: Exclude<NightInfoView, { kind: 'grimoire' }>;
		/** The players tapped for a question. */
		picked: readonly SeatId[];
		nameOf: (seatId: SeatId) => string | undefined;
		characterOf: (id: CharacterId) => Character | undefined;
		/** Answers a question with these players; none where they may choose no one. */
		onConfirm: (seats: readonly SeatId[]) => void;
		onClose: () => void;
		points: readonly SeatPoint[];
		board: { width: number; height: number };
		/** Where it is on the board, in px, for the grim's reminders to keep clear of it. */
		box?: { x: number; y: number; w: number; h: number };
	}

	let {
		info,
		picked,
		nameOf,
		characterOf,
		onConfirm,
		onClose,
		points,
		board,
		box = $bindable()
	}: Props = $props();

	let cardEl = $state<HTMLElement>();
	const source = $derived(info.from ? characterOf(info.from) : undefined);
	const fontOf = (font: FontId | undefined) =>
		font && FONT_IDS.includes(font) && showsMadeFont(preferences.current, 'heading')
			? font
			: undefined;
	const fontStyle = (font: FontId | undefined) => {
		const id = fontOf(font);
		if (!id) return undefined;
		void loadFont(id);
		return Object.entries(fontVariables({ heading: id }, preferences.current.boldText))
			.map(([name, value]) => `${name}: ${value}`)
			.join('; ');
	};
	/** A number, Yes or No fills the card; longer words read as text. */
	const short = (detail: string) => detail.length <= 5 && !info.busy;
</script>

<BoardCard
	label={t('day.storyteller')}
	testid="night-info"
	{points}
	{board}
	even={info.busy}
	wide={!info.busy && info.kind === 'cards' && info.cards.some((c) => c.characters)}
	onClose={info.kind === 'cards' ? onClose : undefined}
	bind:box
>
	{#snippet head()}
		{#if source}<CharacterPiece
				template="badge"
				characterId={source.id}
				character={source}
			/>{:else}<span>{t('day.storyteller')}</span>{/if}
	{/snippet}
	{#snippet corner()}<ReadAloudButton
			target={cardEl}
			subject={JSON.stringify(info)}
			secret
		/>{/snippet}
	{#if info.kind === 'ask'}
		<div class="card" class:even={info.busy} bind:this={cardEl}>
			<strong class="title"
				>{info.title ?? t('show.send.choosePlayers', { count: info.count })}</strong
			>
			<span class="players">
				{#each Array.from({ length: info.count }, (_, i) => picked[i]) as seatId, i (i)}
					{@const name = seatId && nameOf(seatId)}
					<span class="slot" data-empty={!name || undefined}
						>{#if name}<PlayerBadge name={name as PlayerName} />{:else}{i + 1}{/if}</span
					>
				{/each}
			</span>
			<span class="answers"
				>{#if info.orNoOne}<Button variant="quiet" onclick={() => onConfirm([])}
						>{t('show.send.noOne')}</Button
					>{/if}<Button
					variant="accent"
					disabled={picked.length < info.count}
					onclick={() => onConfirm(picked)}>{t('common.confirm')}</Button
				></span
			>
		</div>
	{:else}
		<div class="cards" class:even={info.busy} bind:this={cardEl}>
			{#each info.cards as card, i (i)}
				<div class="card" data-nowrap={card.nowrap} style={fontStyle(card.font)}>
					{#if card.title}<strong class="title"><InfoTokenText text={card.title} /></strong>{/if}
					{#if card.detail}<p
							class="detail"
							class:pill={info.busy && card.detail.length <= 5}
							data-short={short(card.detail) || undefined}
						>
							{card.detail}
						</p>{/if}
					{#if card.seats}
						<span class="players"
							>{#each card.seats as seatId (seatId)}<PlayerBadge
									name={(nameOf(seatId) ?? '') as PlayerName}
								/>{/each}</span
						>
					{/if}
					{#if card.votes}
						<ol class="votes">
							{#each card.votes as { seatId, count } (seatId)}<li>
									<PlayerBadge name={(nameOf(seatId) ?? '') as PlayerName} />
									<!-- Plain: a gold circle would show across the table whose card is only votes. -->
									<CountBadge {count} plain />
								</li>{/each}
						</ol>
					{/if}
					{#each card.characters ?? [] as { id, alignment }, n (n)}
						{@const character = characterOf(id)}
						{#if character}
							{#if !info.busy && card.characters?.length === 1 && info.cards.length === 1}<span
									class="token"
									><CharacterToken
										{character}
										alignment={alignment ?? startsOn(character)}
										size={112}
									/></span
								>{/if}
							{#if info.busy}<CharacterPiece
									template="badge"
									characterId={id}
									{character}
									{alignment}
								/>{:else}<div class="ability">
									<CharacterPiece template="row" characterId={id} {character} {alignment} />
								</div>{/if}
						{/if}
					{/each}
				</div>
			{/each}
		</div>
	{/if}
</BoardCard>

<style>
	.cards {
		display: grid;
		gap: var(--space-4);
	}
	.card {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		text-align: center;
	}
	.title {
		color: var(--heading);
		font-family: var(--font-heading);
		font-size: 1.3rem;
	}
	.detail {
		max-width: 100%;
		margin: 0;
		font-family: var(--font-heading);
		font-size: 1.5rem;
		overflow-wrap: anywhere;
		white-space: pre-line;
	}
	.card[data-nowrap] .detail {
		overflow-x: auto;
		white-space: pre;
	}
	.detail[data-short] {
		padding-block: var(--space-2) var(--space-4);
		font-size: 5rem;
		line-height: 1;
		overflow-wrap: normal;
	}
	.players,
	.answers {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-2);
		max-width: 100%;
	}
	.players {
		font-size: 1.1rem;
	}
	.slot {
		box-sizing: border-box;
		display: grid;
		place-items: center;
		min-width: 4.5rem;
		min-height: 2rem;
	}
	.slot[data-empty] {
		border: 1px dashed var(--border);
		border-radius: var(--radius-full);
		color: var(--on-surface-muted);
	}
	/* A question's words take the same room, short or long, so everyone's card is one size. */
	.even .title {
		display: grid;
		align-content: center;
		min-height: 3lh;
	}
	.even .detail {
		font-size: 1.1rem;
	}
	/* A short answer looks like a player's name in the others' votes. */
	.even .pill {
		padding: var(--space-1) var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-full);
	}
	.votes {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.votes li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}
	.ability {
		width: 100%;
		text-align: start;
	}
	@media (max-width: 40rem) {
		.title {
			font-size: 1.1rem;
		}
		.players {
			font-size: 1rem;
		}
		.slot {
			min-width: 4rem;
		}
		.card {
			gap: var(--space-2);
		}
		.token {
			display: none;
		}
	}
</style>
