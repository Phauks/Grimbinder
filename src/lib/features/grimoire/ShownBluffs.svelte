<script lang="ts">
	import type { Character } from '#lib/core/data/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CharacterToken from '#lib/features/characters/CharacterToken.svelte';
	import { DEMON_SET } from '#lib/features/bluffs/bluffs.ts';
	import { gameHasDemonBluffs } from '#lib/features/modes/bluffs.ts';
	import ReminderTray from './reminders/ReminderTray.svelte';
	import type { Grimoire } from './grimoire.svelte.ts';

	/**
	 * The Demon's bluffs on the Grimoire shown to a player who sees it (the Spy), in the
	 * reminder bank's frame and place, which the bank leaves empty while it is shown (Trevor,
	 * 2026-12-13, option A). Only the Demon's set; none in a mode without bluffs.
	 */
	interface Props {
		grimoire: Grimoire;
		/** Token diameter in px, the bank's. */
		size: number;
	}

	let { grimoire, size }: Props = $props();

	const characters = $derived(grimoire.open.characters);
	const bluffs = $derived(
		(grimoire.game.bluffs[DEMON_SET] ?? []).flatMap((id) => characters.get(id) ?? [])
	);
</script>

{#snippet token(character: Character)}<CharacterToken {character} {size} showName />{/snippet}

{#if gameHasDemonBluffs(grimoire.game, characters)}
	<div data-testid="shown-bluffs">
		<ReminderTray
			label={t('bluffs.title')}
			binLabel={t('bluffs.title')}
			handleLabel={t('bluffs.title')}
			groups={[{ key: 'bluffs', caption: t('bluffs.title'), items: bluffs }]}
			keyOf={(character) => character.id}
			item={token}
			{size}
			over={undefined}
			handle={false}
		/>
	</div>
{/if}
