<script lang="ts">
	import type { CharacterLookup } from '#lib/core/model/index.ts';
	import { endReasonCharacter } from '#lib/core/rules/game-end/saved-end-reason.ts';
	import AlignmentPill from '#lib/features/board/AlignmentPill.svelte';
	import type { EndedGame } from '#lib/features/board/game-progress.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { endReasonLabel } from '#lib/features/game/end-reason-label.ts';
	import { winnerText } from '#lib/features/reference/game-words.svelte.ts';

	/** How the game ended, over its History: who won, and how when that was said (2026-12-23). */
	interface Props {
		ended: Pick<EndedGame, 'winner' | 'reason'>;
		characters: CharacterLookup;
	}
	let { ended, characters }: Props = $props();
	const by = $derived(ended.reason && endReasonCharacter(ended.reason));
</script>

<p class="ended" data-testid="history-ended">
	<AlignmentPill alignment={ended.winner} text={winnerText(ended.winner)} />
	{#if by}<CharacterPiece
			template="badge"
			characterId={by}
			character={characters.get(by)}
		/>{:else if ended.reason}{endReasonLabel(ended.reason, characters)}{/if}
</p>

<style>
	.ended {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
