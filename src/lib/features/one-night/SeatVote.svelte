<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';

	/**
	 * A player's own vote on their own device, for another player (both rulebooks: everyone
	 * points at another player at once). It can change until everyone has voted; then the room
	 * counts them.
	 */
	interface Props {
		players: readonly string[];
		seat: number;
		/** Whom they voted for so far. */
		vote?: number;
		onvote: (seat: number) => void;
		/** A seat no one may vote for (A Fake Artist's Question Master). */
		spared?: number;
		/** What the vote asks, in place of One Night's words. */
		question?: string;
	}

	let { players, seat, vote, onvote, spared, question = t('one-night.voteFor') }: Props = $props();
	let chosen = $state('');
	const options = $derived(
		players.flatMap((name, s) =>
			s === seat || s === spared ? [] : [{ value: String(s), label: name }]
		)
	);
</script>

<p class="lead">
	{vote === undefined ? question : t('one-night.yourVote', { name: players[vote] ?? '' })}
</p>
<ChoiceGroup
	label={t('one-night.vote')}
	hideLabel
	value={chosen || (vote === undefined ? '' : String(vote))}
	{options}
	onChange={(v) => (chosen = v)}
/>
<div class="actions">
	<Button
		variant="accent"
		disabled={!chosen || chosen === String(vote)}
		onclick={() => onvote(Number(chosen))}
		data-testid="vote">{t('one-night.vote')}</Button
	>
</div>
