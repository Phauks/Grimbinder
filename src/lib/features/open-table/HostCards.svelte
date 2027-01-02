<script lang="ts">
	import type { CardsState } from '#lib/core/open-table/card-list.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';

	/** On the device that runs the room: whether people may read the list of the game's cards. */
	interface Props {
		cards: CardsState;
		disabled: boolean;
		onchange: (on: boolean) => void;
	}
	let { cards, disabled, onchange }: Props = $props();
</script>

<div data-testid="open-table-cards-show">
	<Toggle
		label={t('open-table.cardsShow')}
		checked={typeof cards === 'object'}
		disabled={disabled || cards === 'none'}
		fromRoom
		onChange={onchange}
	/>
</div>

<style>
	/* A row of the Session's list, as the ActionRows round it. */
	div {
		padding: var(--space-2) var(--space-1);
		border-bottom: 1px solid var(--border);
	}
</style>
