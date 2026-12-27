<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Popover from '#lib/ui/primitives/Popover.svelte';
	import ReactionRow from './chat/ReactionRow.svelte';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * Sends a quick emoji (Trevor, 2026-12-23), shown on this person's face and seat for a moment;
	 * off while they may not be seen, as at night.
	 */
	interface Props {
		call: VoiceCall;
		/** In a phone's bottom bar, drawn as the call's other buttons there (CallControls). */
		bar?: boolean;
	}
	let { call, bar = false }: Props = $props();

	let reacting = $state(false);
	let button = $state<HTMLButtonElement>();
	const off = $derived(!call.reactions.allowed || !!call.moderation.removed);
</script>

{#if bar}<button
		bind:this={button}
		type="button"
		class="in-bar"
		aria-label={t('voice.react')}
		title={t('voice.react')}
		aria-haspopup="dialog"
		aria-expanded={reacting}
		disabled={off}
		data-testid="call-react"
		onclick={() => (reacting = !reacting)}
		><span class="disc"><Icon name="react" /></span><span>{t('voice.react')}</span></button
	>{:else}<IconButton
		bind:ref={button}
		outlined
		icon="react"
		label={t('voice.react')}
		aria-haspopup="dialog"
		aria-expanded={reacting}
		disabled={off}
		data-testid="call-react"
		onclick={() => (reacting = !reacting)}
	/>{/if}
<Popover bind:open={reacting} title={t('voice.react')} anchor={button} wide>
	<ReactionRow
		mine={[]}
		onPick={(emoji) => {
			call.reactAloud(emoji);
			reacting = false;
		}}
	/>
</Popover>
