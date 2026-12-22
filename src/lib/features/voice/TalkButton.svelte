<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { holding } from '#lib/ui/primitives/holding.ts';
	import type { PushToTalk } from './push-to-talk.svelte.ts';

	/**
	 * Talk, held to be heard: in the middle of a phone's bottom bar on every tab while push to
	 * talk is on (Trevor, 2026-12-22, picked "In the bottom bar"). Drawn as the tabs beside it,
	 * with a ring round its microphone, green while this device is heard, as a talking face.
	 */
	interface Props {
		talk: PushToTalk;
	}
	let { talk }: Props = $props();
</script>

<button
	type="button"
	class="talk"
	aria-label={t('voice.talk.hold')}
	aria-pressed={talk.talking}
	disabled={!talk.ready}
	data-testid="talk-button"
	{@attach holding((on) => talk.hold(on))}
>
	<span class="disc"><Icon name={talk.talking ? 'mic' : 'micOff'} /></span>
	<span>{t('voice.talk.button')}</span>
</button>

<style>
	.talk {
		display: grid;
		place-items: center;
		align-content: center;
		inline-size: 100%;
		block-size: 100%;
		min-block-size: var(--tap-target);
		padding: 0;
		border: 0;
		background: none;
		color: var(--on-surface);
		font-family: var(--font-control);
		font-weight: var(--font-control-weight);
		font-size: 0.85rem;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
	}
	.talk:disabled {
		opacity: 0.5;
	}
	.disc {
		display: grid;
		place-items: center;
		inline-size: 2.1rem;
		block-size: 2.1rem;
		border-radius: 50%;
		background: var(--surface-raised);
		box-shadow: var(--button-ring);
		font-size: 1.25rem;
	}
	.talk[aria-pressed='true'] .disc {
		box-shadow: 0 0 0 calc(0.25 * var(--u)) var(--call-speaking);
	}
</style>
