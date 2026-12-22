<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import CallControls from './CallControls.svelte';
	import { callSettings } from './call-settings.svelte.ts';
	import { gameCallOf } from './game-call.svelte.ts';

	/**
	 * This device's microphone and camera alone, while something else has the middle of the board
	 * where its own face shows (BoardCentreCall): a vote on a nomination. Nothing without a call,
	 * or with the faces beside the board, which keep their own. In a private talk, whose own
	 * controls the vote covers, its Leave too.
	 */
	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);
	const talk = $derived(gameCall?.privateTalk);
</script>

{#if call?.on}
	{#if callSettings.current.view === 'seats' && !talk?.watches}<CallControls {call} />{/if}
	{#if talk?.own || talk?.watches}<IconButton
			outlined
			icon="callRemove"
			label={t(talk.own ? 'voice.talk.leave' : 'voice.talk.stopWatching')}
			onclick={() => call.control({ type: 'voice-talk', do: 'leave' })}
		/>{/if}
{/if}
