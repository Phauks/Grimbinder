<script lang="ts">
	import PageMenuButton from '#lib/features/shell/PageMenuButton.svelte';
	import { APP_NAME } from '#lib/core/app-name.ts';
	import VoiceSpike from '#lib/features/spikes/voice/VoiceSpike.svelte';
</script>

<svelte:head>
	<title>Voice spike · {APP_NAME}</title>
</svelte:head>

<PageMenuButton />

<VoiceSpike />
