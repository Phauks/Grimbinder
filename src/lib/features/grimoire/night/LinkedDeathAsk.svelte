<script lang="ts">
	import { alignmentOf } from '#lib/core/model/index.ts';
	import AbilityText from '#lib/features/characters/AbilityText.svelte';
	import SeatBadge from '#lib/features/board/SeatBadge.svelte';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import BoardReminder from '#lib/features/board/BoardReminder.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';

	/**
	 * A player just marked dead who takes others with them (`linkedDeath`): when one of Cupid's
	 * Lovers dies, the other dies too (Ultimate Werewolf,
	 * https://rulespal.com/ultimate-werewolf-ultimate-edition/rulebook). The same look as the
	 * board's other death asks (`FirstDeathAsk`): Confirm marks the others dead, Cancel leaves
	 * them alive. Rules: `linkedDeaths` in core.
	 */
	interface Props {
		grimoire: Grimoire;
	}

	let { grimoire }: Props = $props();

	const ask = $derived(grimoire.linkedDeathAsk);
	const character = $derived(ask && grimoire.open.characters.get(ask.characterId));

	let open = $state(false);
	$effect(() => {
		if (ask) open = true;
	});
	// Closed any way (Cancel, Escape, the close button): the question is answered.
	$effect(() => {
		if (!open) grimoire.linkedDeathAsk = undefined;
	});

	function markDead() {
		if (!ask) return;
		const { seatIds, characterId } = ask;
		grimoire.linkedDeathAsk = undefined;
		for (const seatId of seatIds)
			grimoire.run({ type: 'SetDead', seatId, dead: true, cause: characterId });
	}
</script>

<ConfirmDialog
	bind:open
	title={t('day.linkedDeath.title')}
	onConfirm={markDead}
	onCancel={() => (grimoire.linkedDeathAsk = undefined)}
>
	{#if ask && character}
		<div class="ability">
			<CharacterPiece template="row" {character} info>
				{#snippet abilityText()}<AbilityText
						text={character.ability}
						names={[character.name]}
					/>{/snippet}
			</CharacterPiece>
		</div>
		<dl class="change">
			<dt>{t('day.linkedDeath.died')}</dt>
			<dd><SeatBadge game={grimoire.game} seatId={ask.seatId} /></dd>
			<dt>{t('day.linkedDeath.also')}</dt>
			<dd class="seats">
				{#each ask.seatIds as seatId (seatId)}
					<SeatBadge game={grimoire.game} {seatId} />
				{/each}
			</dd>
			<dt>{t('day.linkedDeath.reminder')}</dt>
			<dd>
				<BoardReminder
					label={ask.token}
					{character}
					alignment={alignmentOf(grimoire.game, ask.seatId)}
				/>
			</dd>
		</dl>
	{/if}
</ConfirmDialog>

<style>
	.ability {
		margin: 0 0 var(--space-3);
	}
	.change {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: var(--space-1) var(--space-3);
		align-items: center;
		margin: 0;
	}
	.change dt {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	.change dd {
		margin: 0;
	}
	.seats {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}
</style>
