<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import Servers from './Servers.svelte';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/** Servers before a game starts, where the Room has no Call view (RoomSetupRows). */
	interface Props {
		call: VoiceCall;
		runs: boolean;
		open: boolean;
	}
	let { call, runs, open = $bindable() }: Props = $props();
</script>

<Dialog bind:open title={t('voice.servers.title')}><Servers {call} {runs} /></Dialog>
