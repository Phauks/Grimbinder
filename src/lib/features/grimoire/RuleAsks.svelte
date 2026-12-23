<script lang="ts">
	import AlignmentAsk from './night/AlignmentAsk.svelte';
	import StarPassPrompt from './night/StarPassPrompt.svelte';
	import FirstDeathAsk from './night/FirstDeathAsk.svelte';
	import DawnDuskAsks from './night/DawnDuskAsks.svelte';
	import ExplosionAsk from './night/ExplosionAsk.svelte';
	import ReincarnateAsk from './night/ReincarnateAsk.svelte';
	import LinkedDeathAsk from './night/LinkedDeathAsk.svelte';
	import ReminderAsk from './reminders/ReminderAsk.svelte';
	import type { Grimoire } from './grimoire.svelte.ts';

	/**
	 * The questions rules ask the Storyteller over the board, each opened by what just happened in
	 * the game: a change of alignment, a star pass, a death that asks something. Every one shows
	 * nothing until its rule has something to ask.
	 */
	interface Props {
		grimoire: Grimoire;
		/** The game has ended, so a star pass is no longer asked about. */
		over: boolean;
	}
	let { grimoire, over }: Props = $props();
</script>

<AlignmentAsk {grimoire} />
<StarPassPrompt {grimoire} active={!over && !grimoire.open.viewOnly} />
<FirstDeathAsk {grimoire} />
<DawnDuskAsks {grimoire} />
<ExplosionAsk {grimoire} />
<ReincarnateAsk {grimoire} />
<LinkedDeathAsk {grimoire} />
<ReminderAsk {grimoire} />
