<script lang="ts">
	import PageMenuButton from '#lib/features/shell/PageMenuButton.svelte';
	import { APP_NAME } from '#lib/core/brand.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import JinxNote from '#lib/features/characters/JinxNote.svelte';
	import type { CharacterId, Jinx } from '#lib/core/data/index.ts';

	// A sample jinx, so a joined pair sits beside the single badges above (badge-seams.e2e.ts).
	const jinx: Jinx = {
		characters: ['spy' as CharacterId, 'poppygrower' as CharacterId],
		reason: 'Sample jinx text.'
	};
</script>

<svelte:head>
	<title>Badges spike · {APP_NAME}</title>
</svelte:head>

<PageMenuButton />

<main>
	<h1>Pre-day reminders (preview)</h1>
	<p class="note">Sample sentences only; the real list comes from the rules engine. Tap a badge.</p>
	<ul>
		<li>
			<CharacterPiece template="badge" characterId="witch" playerName="Sam" /> has chosen <CharacterPiece
				template="badge"
				characterId="librarian"
				playerName="Alex"
			/>
		</li>
		<li><CharacterPiece template="badge" characterId="saint" /> is alive</li>
		<li><CharacterPiece template="badge" characterId="slayer" playerName="Jo" /> is poisoned</li>
		<li><CharacterPiece template="badge" characterId="virgin" /> has not been nominated</li>
		<li><CharacterPiece template="badge" characterId="gossip" /> may make a public statement</li>
		<li><CharacterPiece template="badge" characterId="beggar" alignment="evil" /> is evil</li>
	</ul>
	<div data-testid="sample-jinx"><JinxNote {jinx} /></div>
</main>

<style>
	main {
		max-width: calc(40 * var(--u));
		margin: 0 auto;
		padding: var(--space-4, calc(1 * var(--u)));
	}
	h1 {
		font-family: var(--font-heading);
	}
	.note {
		color: var(--on-surface-muted);
	}
	ul {
		display: grid;
		gap: var(--space-3, calc(0.75 * var(--u)));
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2, calc(0.5 * var(--u)));
	}
</style>
