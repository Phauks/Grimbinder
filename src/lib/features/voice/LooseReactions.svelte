<script lang="ts">
	import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NameText from '#lib/ui/primitives/NameText.svelte';
	import { looseReactions } from './loose-reactions.ts';
	import ReactionMark from './ReactionMark.svelte';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * The quick emoji of people with neither a seat nor a face here, with their name: in the middle
	 * of the board, where the Storyteller's face would be, or at the foot of a shared screen. Gone
	 * after a few seconds, and never in the way of a press. Its parent is positioned.
	 */
	interface Props {
		call: VoiceCall;
		/** A shared screen is over the board. */
		covered?: boolean;
	}
	let { call, covered = false }: Props = $props();
	const people = $derived(looseReactions(call, covered));
</script>

{#if people.length}<ul class:covered data-screenshot="skip" data-testid="loose-reactions">
		{#each people as who (who)}<li>
				<ReactionMark {who} /><NameText
					name={who === STORYTELLER ? t('voice.call.storyteller') : (call.names[who] ?? '')}
					colour={call.colours[who]}
				/>
			</li>{/each}
	</ul>{/if}

<style>
	ul {
		position: absolute;
		inset-block-start: 50%;
		inset-inline-start: 50%;
		translate: -50% -50%;
		z-index: var(--z-above);
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
		pointer-events: none;
	}
	ul.covered {
		inset-block: auto var(--space-2);
		translate: -50% 0;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		padding: var(--space-1) var(--space-2) var(--space-1) var(--space-1);
		border-radius: var(--radius-full);
		background: var(--surface);
		box-shadow: var(--shadow);
		white-space: nowrap;
	}
</style>
