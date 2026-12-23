<script lang="ts">
	import type { SeatId } from '#lib/core/model/index.ts';
	import {
		answerTokens,
		type AnswerToken,
		type AskedPlayers
	} from '#lib/core/rules/night/asked-players.ts';
	import { seatName } from '#lib/features/game/seat-label.ts';
	import AskPlayer from '#lib/features/show/AskPlayer.svelte';
	import { useNightSend } from '#lib/features/show/night-send.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/**
	 * Ask above the tokens that mark whom a step's player chooses (plan M161; `askedPlayers`: the
	 * Poisoner, the Monk, the Imp), in an online game. What they answer stands beside it: a tap
	 * puts the tokens there. Never by itself, as a protected or a drunk choice may get none.
	 */
	interface Props {
		seatId: SeatId;
		asked: AskedPlayers;
		/** The step's token rows: every copy, and where it is. */
		rows: Parameters<typeof answerTokens>[2];
		onplace: (token: AnswerToken) => void;
	}

	let { seatId, asked, rows, onplace }: Props = $props();

	const send = useNightSend();
	const answer = $derived(send?.sent(`ask:${seatId}`)[0]?.answer);
	const toPlace = $derived(answer ? answerTokens(asked.tokens, answer, rows) : []);
</script>

{#if send?.on}
	<span class="ask" data-testid="ask-tokens">
		<AskPlayer {seatId} count={asked.tokens.length} orNoOne={asked.orNoOne} />
		<!-- Its place is beside Ask from the start, so an answer moves nothing. -->
		<span class="answer" role="status"
			>{#if answer?.length}<Button
					variant="quiet"
					icon="reminder"
					title={t('show.send.place')}
					disabled={toPlace.length === 0}
					aria-label={`${t('show.send.place')} ${answer

						.map((s) => seatName(send.game, s))
						.join(', ')}`}
					onclick={() => {
						for (const token of toPlace) onplace(token);
					}}
					><span class="names"
						>{#each answer as chosen (chosen)}<PlayerBadge
								name={seatName(send.game, chosen)}
							/>{/each}</span
					></Button
				>{:else if answer}{t('show.send.noOne')}{/if}</span
		>
	</span>
{/if}

<style>
	.ask {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		max-width: 100%;
		margin-block: var(--space-1);
	}
	.answer {
		display: inline-flex;
		min-width: 0;
		color: var(--on-surface-muted);
	}
	.answer :global(.button) {
		min-width: 0;
		gap: var(--space-1);
		padding-inline: var(--space-2);
	}
	.names {
		display: flex;
		gap: var(--space-1);
		min-width: 0;
		overflow: hidden;
	}
</style>
