<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { SecretChoiceRule } from '#lib/core/secret-choice/types.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import ChoiceInput from './ChoiceInput.svelte';

	/**
	 * Someone without a device of their own chooses on the Storyteller's. It fills the screen, so
	 * the grimoire is out of sight, and still does once they have chosen, until it is handed back.
	 */
	interface Props {
		open: boolean;
		rule: SecretChoiceRule;
		name: PlayerName;
		/** The Storyteller's own choice, so there is nobody to hand it back to. */
		own?: boolean;
		seats: readonly { seatId: string; name: PlayerName }[];
		onPick: (pick: string) => void;
	}

	let { open = $bindable(), rule, name, own = false, seats, onPick }: Props = $props();

	let chosen = $state(false);
	$effect(() => {
		if (open) chosen = false;
	});
	function pick(value: string) {
		onPick(value);
		if (own) open = false;
		else chosen = true;
	}
</script>

<Dialog bind:open title={rule.name} size="screen" closeButton={!chosen} beforeClose={() => !chosen}>
	<div class="in" data-testid="pass-device">
		<span class="for"><PlayerBadge {name} /></span>
		{#if chosen}
			<h3>{t('secret-choice.back')}</h3>
			<Button
				variant="accent"
				onclick={() => {
					chosen = false;
					open = false;
				}}>{t('secret-choice.done')}</Button
			>
		{:else}
			<h3>{t('secret-choice.ask')}</h3>
			<ChoiceInput {rule} {seats} onPick={pick} />
		{/if}
	</div>
</Dialog>

<style>
	.in {
		display: grid;
		align-content: center;
		justify-items: center;
		gap: var(--space-4);
		width: min(24rem, 100%);
		min-height: min(70dvh, 30rem);
		margin-inline: auto;
		text-align: center;
		--choice-size: 4.2rem;
	}
	.for {
		font-size: 1.5rem;
	}
	h3 {
		margin: 0;
		color: var(--heading);
		font-size: 1.6rem;
	}
</style>
