<script lang="ts">
	import BuilderPart from './BuilderPart.svelte';
	import NarratorPart from './NarratorPart.svelte';
	import type { PieceProps } from './designer-pieces.ts';
	import BoardDealing from './dealing/BoardDealing.svelte';

	/**
	 * One part of the file, drawn from the format guide: a game part (`game.<part>`, shown as the
	 * game has it until the file changes it) or a setup part (`setup.<part>`).
	 */
	let { designer, section }: PieceProps = $props();

	const root = $derived(section.id.startsWith('game.') ? 'game' : 'setup');
	const base = $derived(designer.baseGame);
	const setGamePart = (part: string) => (v: unknown) => designer.setGamePart(part, v);
</script>

{#snippet dealing(value: unknown)}
	<BoardDealing {designer} {value} onChange={setGamePart('setup')} />
{/snippet}

{#if section.id === 'game.narrator'}
	<NarratorPart {designer} {section} />
{:else if section.part}
	{@const part = section.part}
	{#if root === 'game'}
		<BuilderPart
			{part}
			root="game"
			value={designer.gameParts[part.part]}
			base={base ? { value: base.parts[part.part], game: base.name } : undefined}
			problems={section.problems}
			onChange={setGamePart(part.part)}
			onGuide={designer.guide}
			settings={part.part === 'setup' ? dealing : undefined}
		/>
	{:else}
		<BuilderPart
			{part}
			value={designer.setupParts[part.part]}
			problems={section.problems}
			onChange={(v) => designer.set(['setup', part.part], v)}
			onGuide={designer.guide}
		/>
	{/if}
{/if}
