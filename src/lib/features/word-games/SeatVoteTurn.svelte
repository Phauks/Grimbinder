<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Chip from '#lib/ui/primitives/Chip.svelte';

	/**
	 * The table votes aloud and the phone records who it named: a tap on that player's seat
	 * round the table (TableGameScreen's `onseat`), or no one when the vote tied. The button
	 * stays off until a choice is made.
	 */
	interface Props {
		/** The seat chosen, `null` for no one; none until the table has named someone. */
		vote: number | null | undefined;
		revealLabel: string;
		onvote: (seat: number | null) => void;
	}

	let { vote = $bindable(), revealLabel, onvote }: Props = $props();
</script>

<p class="lead">{t('word-games.voteSeat')}</p>
<div>
	<Chip pressed={vote === null} onclick={() => (vote = null)}>{t('word-games.noOne')}</Chip>
</div>
<div class="actions">
	<Button
		variant="accent"
		disabled={vote === undefined}
		onclick={() => vote !== undefined && onvote(vote)}>{revealLabel}</Button
	>
</div>
