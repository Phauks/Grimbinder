<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { gameCallOf } from '../game-call.svelte.ts';

	/**
	 * Out of the private talk this device is in, or watches, while a vote on a nomination has the
	 * middle of the board, where the talk's own controls are (TalkBar). Nothing without one.
	 */
	const gameCall = gameCallOf();
	const talk = $derived(gameCall?.privateTalk);
</script>

{#if talk?.own || (talk?.watches && !talk.along)}<IconButton
		outlined
		icon="callRemove"
		label={t(talk.own ? 'voice.talk.leave' : 'voice.talk.stopWatching')}
		onclick={() => gameCall?.call?.control({ type: 'voice-talk', do: 'leave' })}
	/>{/if}
