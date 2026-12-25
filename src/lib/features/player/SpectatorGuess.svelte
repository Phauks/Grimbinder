<script lang="ts">
	import type { LoadedScript } from '#lib/core/data/index.ts';
	import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
	import type { SeatId } from '#lib/core/model/index.ts';
	import { guessQuestion } from '#lib/core/rules/spectator-guesses.ts';
	import { guessSeats } from '#lib/core/sync/room-guesses.ts';
	import AlignmentPill from '#lib/features/board/AlignmentPill.svelte';
	import {
		alignmentLabel,
		alignmentWord,
		typeLabel
	} from '#lib/features/reference/game-words.svelte.ts';
	import { phaseText } from '#lib/features/reference/phase-text.ts';
	import { finishedGame, type FinishedGame } from '#lib/features/room/guess-answer.ts';
	import GuessResults from '#lib/features/room/GuessResults.svelte';
	import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/**
	 * Someone watching guesses who is evil (plan M174; Trevor, 2026-12-23): theirs alone until the
	 * game is over, then the pane shows everyone what every spectator guessed.
	 */
	interface Props {
		player: RoomPlayer;
		script: LoadedScript;
	}

	let { player, script }: Props = $props();

	const ruleset = $derived(rulesetOf(script));
	const view = $derived(player.view);
	const seats = $derived(guessSeats(view?.public?.seats ?? []));
	const question = $derived(guessQuestion(ruleset, seats.length));
	const guesses = $derived(view?.guesses ?? []);
	/** What was last sent, shown until the room's own answer comes back. */
	let sent = $state.raw<{ after: typeof guesses; picks: SeatId[]; lead?: SeatId }>();
	const now = $derived(sent && sent.after === guesses ? sent : guesses.at(-1));
	const picks = $derived(now?.picks ?? []);
	const lead = $derived(now?.lead);
	const earlier = $derived(guesses.slice(0, -1).toReversed());
	const full = $derived(!!question && picks.length >= question.most);
	const offline = $derived(player.status !== 'open');

	function send(next: SeatId[], nextLead?: SeatId) {
		const kept = nextLead && next.includes(nextLead) ? nextLead : undefined;
		if (player.sendGuess(next, kept)) sent = { after: guesses, picks: next, lead: kept };
	}
	const toggle = (seat: SeatId) =>
		send(picks.includes(seat) ? picks.filter((s) => s !== seat) : [...picks, seat], lead);

	const name = (id: SeatId) => {
		const seat = seats.find((s) => s.seatId === id);
		return seat?.playerName ?? t('common.seat', { number: seat?.seatNumber ?? 0 });
	};
	/** "Who is evil?", or "Who are the Werewolves?" for a team named as many. */
	const title = $derived.by(() => {
		if (!question) return '';
		const label = alignmentLabel(question.team);
		return label === t('characters.evil')
			? t('guesses.whoIs', { team: alignmentWord(question.team) })
			: t('guesses.whoAre', { team: label });
	});

	let finished = $state.raw<FinishedGame>();
	$effect(() => {
		const shared = player.revealed?.grimoire;
		finished = undefined;
		if (!shared) return;
		void finishedGame(shared).then((game) => {
			if (player.revealed?.grimoire === shared) finished = game;
		});
	});
</script>

{#snippet who(id: SeatId)}
	{@const seat = seats.find((s) => s.seatId === id)}
	{#if seat?.playerName}<PlayerBadge name={seat.playerName} />{:else}<span>{name(id)}</span>{/if}
{/snippet}

{#if question && view?.guessed}
	<GuessResults guessed={view.guessed} {seats} {question} {ruleset} {finished} />
{:else if question}
	<div class="guess" data-testid="spectator-guess">
		<PageSection {title} level={3}>
			{#snippet aside()}<span class="muted" data-testid="guess-count"
					>{t('guesses.of', { count: picks.length, total: question.most })}</span
				>{/snippet}
			<ul class="grid">
				{#each seats as seat (seat.seatId)}
					{@const on = picks.includes(seat.seatId)}
					<li>
						<button
							type="button"
							aria-pressed={on}
							disabled={offline || (full && !on)}
							onclick={() => toggle(seat.seatId)}
						>
							{@render who(seat.seatId)}
							{#if seat.dead}<span class="muted"
									><Icon name="dead" label={t('guesses.dead')} /></span
								>{/if}
							{#if on}<span class="end"><AlignmentPill alignment={question.team} /></span>{/if}
						</button>
					</li>
				{/each}
			</ul>
		</PageSection>
		{#if question.lead}
			<Select
				label={t('guesses.whichLead', { lead: typeLabel(question.lead) })}
				value={lead ?? ''}
				options={[
					{ value: '', label: t('common.none') },
					...picks.map((id) => ({ value: id, label: name(id) }))
				]}
				disabled={offline || !picks.length}
				onChange={(value) => send(picks, (value || undefined) as SeatId | undefined)}
			/>
		{/if}
		<PageSection title={t('guesses.earlier')} level={3}>
			<ul class="rows" data-testid="guess-earlier">
				{#each earlier as guess (`${guess.kind}${guess.number}`)}
					<li>
						<span class="muted">{phaseText(guess)}</span>
						{#each guess.picks as id (id)}{@render who(id)}{:else}<NoneState inline />{/each}
					</li>
				{:else}
					<NoneState as="li" icon="watchers" text={t('none.earlierGuesses')} />
				{/each}
			</ul>
		</PageSection>
	</div>
{/if}

<style>
	.guess {
		display: grid;
		gap: var(--space-4);
		padding-block-start: var(--space-2);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-2);
	}
	.grid button {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		inline-size: 100%;
		min-block-size: var(--tap-target);
		padding: 0 var(--space-3);
		border: var(--card-border);
		border-radius: var(--radius-sm);
		background: var(--surface-raised);
		color: var(--on-surface);
		font: inherit;
		cursor: pointer;
		touch-action: manipulation;
	}
	.grid button[aria-pressed='true'] {
		border-color: var(--evil);
		background: var(--surface-selected);
	}
	.grid button:disabled {
		cursor: default;
		opacity: 0.6;
	}
	.end {
		margin-inline-start: auto;
	}
	.rows > li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		min-block-size: var(--tap-target);
		border-block-end: var(--card-border);
	}
	.rows > li:last-child {
		border-block-end: 0;
	}
	.muted {
		color: var(--on-surface-muted);
	}
</style>
