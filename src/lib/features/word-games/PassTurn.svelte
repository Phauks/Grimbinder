<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/**
	 * Whose secret card is next, and the button that hands the phone on once they have seen it
	 * (SecretCard, in the middle of the table).
	 */
	interface Props {
		name: string;
		/** The last player to see their card: the button starts the game instead. */
		last: boolean;
		/** The last player's button, when the game goes on to something other than clues. */
		lastLabel?: string;
		onseen: () => void;
	}

	let { name, last, lastLabel, onseen }: Props = $props();
</script>

<p class="lead">{t('word-games.passTo')}</p>
<p class="who"><PlayerBadge {name} /></p>
<div class="actions">
	<Button variant="accent" onclick={onseen}
		>{last ? (lastLabel ?? t('word-games.seenLast')) : t('word-games.seen')}</Button
	>
</div>
