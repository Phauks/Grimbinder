<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { ACCOLADES, summarizeFeedback, type AccoladeId } from '#lib/core/feedback/index.ts';
	import type { SavedFeedbackEntry } from '#lib/core/feedback/index.ts';
	import type { PlayerName } from '#lib/core/data/index.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import AccoladeBadge from './AccoladeBadge.svelte';
	import RatingStars from './RatingStars.svelte';

	/**
	 * Players' feedback, as the Storyteller reads it (Trevor, 2026-10-25): the totals, then each
	 * player's rating, accolades and comment, named only when they chose to be. One game's
	 * (board ⋯ › Player feedback) or a script's over all its games (History › Scripts, Trevor
	 * 2026-10-20: ratings and accolades stay with the script).
	 */
	interface Props {
		entries: readonly SavedFeedbackEntry[];
		/** The seat's number in its game, when one game's feedback is shown. */
		seatOf?: (seatId: string) => number | undefined;
	}

	let { entries, seatOf }: Props = $props();

	const uid = $props.id();

	const summary = $derived(summarizeFeedback(entries.map((e) => e.feedback)));
	const given = $derived(summary.accolades.filter((a) => a.count > 0));
	const emoji = (id: AccoladeId) => ACCOLADES.find((a) => a.id === id)?.emoji ?? '';
	const accoladeText = (id: AccoladeId) => `${emoji(id)} ${t(`room.feedback.accolade.${id}`)}`;
</script>

<div class="feedback" data-testid="game-feedback">
	<section aria-label={t('room.feedback.rating')}>
		<p class="average" data-testid="feedback-average">
			{#if summary.rating === undefined}
				<NoneState icon="favourite" text={t('none.ratings')} />
			{:else}
				<strong>{t('room.feedback.ratingValue', { rating: intl.number(summary.rating) })}</strong>
				<RatingStars rating={summary.rating} />
				<span class="muted">{t('room.feedback.ratedCount', { count: summary.ratings })}</span>
			{/if}
		</p>
		<!-- The Storyteller's own stars, apart from the game's (2026-12-23). -->
		{#if summary.storyteller !== undefined}
			<p class="rated" data-testid="feedback-storyteller-average">
				<span>{t('room.feedback.theHost')}</span>
				<RatingStars rating={summary.storyteller} />
				<span class="muted"
					>{t('room.feedback.ratingValue', { rating: intl.number(summary.storyteller) })}
					{t('room.feedback.ratedCount', { count: summary.storytellerRatings })}</span
				>
			</p>
		{/if}
	</section>
	<section aria-labelledby="{uid}-accolades">
		<h3 id="{uid}-accolades">{t('room.feedback.accolades')}</h3>
		{#if given.length === 0}
			<NoneState icon="achievement" text={t('none.accolades')} />
		{:else}
			<ul class="badges" data-testid="feedback-accolade-counts">
				{#each given as { id, count } (id)}
					<li><AccoladeBadge {id} {count} /></li>
				{/each}
			</ul>
		{/if}
	</section>
	<section aria-labelledby="{uid}-entries">
		<h3 id="{uid}-entries">{t('room.feedback.entries')}</h3>
		{#if entries.length === 0}
			<NoneState icon="feedback" text={t('none.feedback')} />
		{:else}
			<ul class="entries">
				{#each entries as entry (entry.id)}
					{@const seat = entry.seatId ? seatOf?.(entry.seatId) : undefined}
					<li data-testid="feedback-entry">
						<div class="line">
							<span class="who">
								{#if entry.feedback.anonymous || (!entry.name && seat === undefined)}
									<span class="muted">{t('room.feedback.anonymous')}</span>
								{:else}
									{#if entry.name}<PlayerBadge name={entry.name as PlayerName} />{/if}
									{#if seat !== undefined}<span class="muted"
											>{t('common.seat', { number: seat })}</span
										>{/if}
								{/if}
							</span>
							{#if entry.feedback.rating !== undefined}
								<span class="rated">
									<RatingStars rating={entry.feedback.rating} />
									<span class="muted"
										>{t('room.feedback.ratingValue', {
											rating: intl.number(entry.feedback.rating)
										})}</span
									>
								</span>
							{/if}
						</div>
						{#if entry.feedback.storyteller !== undefined}
							<div class="line">
								<span class="muted">{t('room.feedback.theHost')}</span>
								<span class="rated">
									<RatingStars rating={entry.feedback.storyteller} />
									<span class="muted"
										>{t('room.feedback.ratingValue', {
											rating: intl.number(entry.feedback.storyteller)
										})}</span
									>
								</span>
							</div>
						{/if}
						{#if entry.feedback.comment}
							<p class="comment">{entry.feedback.comment}</p>
						{/if}
						{#if entry.feedback.accolades.length > 0}
							<p class="muted">{entry.feedback.accolades.map(accoladeText).join(' · ')}</p>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</div>

<style>
	.feedback {
		display: grid;
		gap: var(--space-4);
	}
	h3 {
		margin: 0 0 var(--space-1);
		font-size: 1rem;
	}
	p {
		margin: 0;
	}
	ul {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.average,
	.line,
	.who,
	.rated {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
	}
	.average {
		font-size: 1.3rem;
	}
	.average strong {
		color: var(--heading);
		font-family: var(--font-heading);
		font-size: 1.8rem;
		line-height: 1.1;
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	.badges {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3) var(--space-2);
	}
	/* One card for each player: who and their stars on a line, then their words. */
	.entries li {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-3);
		border: 0.0625rem solid var(--border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		color: var(--on-surface);
	}
	.line {
		justify-content: space-between;
	}
	.comment {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
</style>
