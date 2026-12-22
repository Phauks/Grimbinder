<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';

	/**
	 * A player's own vote on their own device: they tap a seat round the table
	 * (TableGameScreen's `onseat`), then send it. It can change until everyone has voted.
	 */
	interface Props {
		players: readonly string[];
		question: string;
		/** Whom they have voted for so far. */
		vote?: number;
		/** The seat tapped. */
		chosen: number | undefined;
		onvote: (seat: number) => void;
	}

	let { players, question, vote, chosen, onvote }: Props = $props();
</script>

<p class="who" data-testid="my-vote">
	{vote === undefined ? question : t('one-night.yourVote', { name: players[vote] ?? '' })}
</p>
<div class="actions">
	<Button
		variant="accent"
		disabled={chosen === undefined || chosen === vote}
		onclick={() => chosen !== undefined && onvote(chosen)}
		data-testid="vote">{t('one-night.vote')}</Button
	>
</div>
