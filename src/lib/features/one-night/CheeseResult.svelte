<script lang="ts">
	import type { CheeseTableView } from '#lib/core/one-night/cheese-party.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/** Who got the most votes and who wins Cheese Thief, in the middle of the table at the end. */
	interface Props {
		end: NonNullable<CheeseTableView['end']>;
		players: readonly string[];
	}

	let { end, players }: Props = $props();
	const names = $derived(end.most.map((s) => players[s] ?? '').join(', '));
</script>

<p class="lead" data-testid="most-voted">{t('one-night.mostVoted', { names })}</p>
<p class="who" data-testid="sides">{t(`one-night.cheese.${end.result.side}`)}</p>
