<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import type { TalkNow } from './talk-now.ts';
	import SeenOutside from '../places/SeenOutside.svelte';
	import TalkWatchers from './TalkWatchers.svelte';

	/** That this is private, and how many spectators watch it. */
	interface Props {
		call: VoiceCall;
		talk: TalkNow;
	}
	let { call, talk }: Props = $props();
</script>

<div class="title">
	<Icon name="lock" />{t('voice.talk.title')}
	<!-- The Storyteller's word with a player is watched by nobody. -->
	{#if talk.own || talk.watches}<TalkWatchers {call} watchers={talk.watchers} />{/if}
</div>
{#if talk.own}<SeenOutside {call} of="talk" />{/if}

<style>
	.title {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		min-height: var(--tap-target);
		color: var(--heading);
		font-weight: 700;
	}
</style>
