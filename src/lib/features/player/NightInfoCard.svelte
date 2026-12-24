<script lang="ts">
	import type { Character, CharacterId } from '#lib/core/data/index.ts';
	import { defaultAlignment, type PlayerName } from '#lib/core/data/index.ts';
	import { FONT_IDS, type FontId } from '#lib/core/data/fonts.ts';
	import type { SeatId } from '#lib/core/model/index.ts';
	import type { NightInfoView } from '#lib/core/sync/room.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import CharacterToken from '#lib/features/characters/CharacterToken.svelte';
	import InfoTokenText from '#lib/features/info-tokens/InfoTokenText.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { fontVariables, loadFont } from '#lib/ui/fonts/catalogue.ts';
	import { showsMadeFont } from '#lib/ui/preferences.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ReadAloudButton from '#lib/ui/primitives/ReadAloudButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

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
		/** The card's size, for the grim's reminders to keep clear of it. */
		width?: number;
		height?: number;
	}

	let {
		info,
		picked,
		nameOf,
		characterOf,
		onConfirm,
		onClose,
		width = $bindable(0),
		height = $bindable(0)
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
	const short = (detail: string) => detail.length <= 5;
</script>

<section
	class="night-info"
	class:reads={preferences.current.readAloud}
	class:shows={info.kind === 'cards'}
	class:wide={info.kind === 'cards' && info.cards.some((c) => c.characters)}
	aria-label={t('day.storyteller')}
	aria-live="polite"
	data-testid="night-info"
	bind:offsetWidth={width}
	bind:offsetHeight={height}
>
	<header>
		{#if source}<CharacterPiece
				template="badge"
				characterId={source.id}
				character={source}
			/>{:else}<span>{t('day.storyteller')}</span>{/if}
		<!-- Only the card itself is announced as it changes. -->
		<span class="corner" aria-live="off">
			<ReadAloudButton target={cardEl} subject={JSON.stringify(info)} secret />
			{#if info.kind === 'cards'}<IconButton
					icon="close"
					label={t('common.close')}
					onclick={onClose}
				/>{/if}
		</span>
	</header>
	{#if info.kind === 'ask'}
		<div class="card" bind:this={cardEl}>
			<strong class="title">{t('show.send.choosePlayers', { count: info.count })}</strong>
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
		<div class="cards" bind:this={cardEl} {@attach moreGlow}>
			{#each info.cards as card, i (i)}
				<div class="card" data-nowrap={card.nowrap} style={fontStyle(card.font)}>
					{#if card.title}<strong class="title"><InfoTokenText text={card.title} /></strong>{/if}
					{#if card.detail}<p class="detail" data-short={short(card.detail) || undefined}>
							{card.detail}
						</p>{/if}
					{#if card.seats}
						<span class="players"
							>{#each card.seats as seatId (seatId)}<PlayerBadge
									name={(nameOf(seatId) ?? '') as PlayerName}
								/>{/each}</span
						>
					{/if}
					{#each card.characters ?? [] as { id, alignment }, n (n)}
						{@const character = characterOf(id)}
						{#if character}
							{#if card.characters?.length === 1 && info.cards.length === 1}<span class="token"
									><CharacterToken
										{character}
										alignment={alignment ?? defaultAlignment(character.type)}
										size={112}
									/></span
								>{/if}
							<div class="ability">
								<CharacterPiece template="row" characterId={id} {character} {alignment} />
							</div>
						{/if}
					{/each}
				</div>
			{/each}
		</div>
	{/if}
</section>

<style>
	.night-info {
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		width: min(21rem, 52vw);
		max-height: var(--night-info-room, 80dvh);
		padding: 0 var(--space-2) var(--space-4) var(--space-4);
		border: 1px solid var(--heading);
		border-radius: var(--radius-lg);
		background: var(--surface-raised);
		box-shadow: var(--shadow);
		color: var(--on-surface);
	}
	header {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: space-between;
		min-height: var(--tap-target);
		color: var(--on-surface-muted);
		font-size: 0.95rem;
	}
	.corner {
		display: flex;
	}
	.cards {
		display: grid;
		gap: var(--space-4);
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.card {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		padding-inline-end: var(--space-2);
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
	.ability {
		width: 100%;
		text-align: start;
	}
	@media (max-width: 40rem) {
		.night-info {
			width: 11.5rem;
			padding: 0 var(--space-1) var(--space-3) var(--space-3);
		}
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
		/* Room for the speaker beside the name; a question stays narrow, clear of the seats. */
		.reads {
			width: 13rem;
		}
		.reads.shows {
			width: 15.5rem;
		}
		.wide,
		.wide.reads {
			width: calc(100vw - 2 * var(--space-4));
		}
		.token {
			display: none;
		}
	}
</style>
