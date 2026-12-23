<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Popover from '#lib/ui/primitives/Popover.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import { talkName } from './talk-names.ts';

	/**
	 * How many spectators watch a private talk, on it for as long as it lasts, and who once tapped
	 * (Trevor, 2026-12-22: "show that number of viewers or names are watching").
	 */
	interface Props {
		call: VoiceCall;
		watchers: readonly string[];
	}
	let { call, watchers }: Props = $props();
	let open = $state(false);
	let button = $state<HTMLButtonElement>();
</script>

<button
	type="button"
	bind:this={button}
	class:some={watchers.length > 0}
	aria-label={t('voice.talk.watching', { count: watchers.length })}
	data-testid="talk-watchers"
	onclick={() => (open = !open)}
	><Icon name="watchers" /><CountBadge count={watchers.length} /></button
>
<Popover bind:open title={t('voice.talk.watchers')} anchor={button}>
	<ul data-testid="talk-watcher-names">
		{#each watchers as id (id)}<li>{talkName(call, id)}</li>{:else}<NoneState
				as="li"
				icon="watchers"
				text={t('none.spectators')}
			/>{/each}
	</ul>
</Popover>

<style>
	button {
		all: unset;
		box-sizing: border-box;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.3em;
		min-width: var(--tap-target);
		min-height: var(--tap-target);
		padding-inline: var(--space-1);
		color: var(--on-surface-muted);
		/* None of the board's outline round words (TalkCentre) in the badge. */
		text-shadow: none;
		font-variant-numeric: tabular-nums;
		cursor: pointer;
	}
	button.some {
		color: var(--on-surface);
	}
	button:focus-visible {
		box-shadow: var(--focus-glow);
		border-radius: var(--radius-md);
	}
	ul {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
