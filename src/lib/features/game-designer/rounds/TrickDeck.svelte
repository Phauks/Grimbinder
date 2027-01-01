<script lang="ts">
	import { trickDraft, withNewSuit, withoutSuit } from '#lib/core/trick-games/edit.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { Designer } from '../designer.svelte.ts';
	import EntryList from '../table/EntryList.svelte';
	import { changeTrick } from './round-games.ts';
	import TrickSetting from './TrickSetting.svelte';

	/** The cards of a trick-taking game: its ranks, and its suits. */
	let { designer }: { designer: Designer } = $props();
	const { suits } = $derived(trickDraft(designer.gameParts).deck);
</script>

{#each ['low', 'high', 'deal', 'names', 'without'] as name (name)}
	<TrickSetting {designer} of="game.deck" at={['game', 'deck']} {name} />
{/each}
<EntryList
	{designer}
	path="game.deck.suits"
	entries={suits.map(({ id, many }) => ({ id, label: many || id, locked: suits.length === 1 }))}
	fields={['one', 'many', 'icon', 'colour']}
	onRemove={(id) => changeTrick(designer, (g) => withoutSuit(g, id))}
	add={{
		label: t('trick-designer.newSuit'),
		run: (name) => changeTrick(designer, (g) => withNewSuit(g, name))
	}}
/>
