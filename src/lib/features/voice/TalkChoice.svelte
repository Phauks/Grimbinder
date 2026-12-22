<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import { callSettings } from './call-settings.svelte.ts';
	import { talkKeyOf, type PushToTalk } from './push-to-talk.svelte.ts';

	/**
	 * Open microphone or Push to talk, and the key to hold, in the Voice and video dialog
	 * (Trevor, 2026-12-22). The key shows where there is a mouse, so a keyboard: a phone has its
	 * Talk button.
	 */
	interface Props {
		talk: PushToTalk;
	}
	let { talk }: Props = $props();

	/** Waiting for the new key to be pressed. */
	let asking = $state(false);
	function take(event: KeyboardEvent) {
		if (!asking) return;
		// Tab and Escape do what they always do, and leave the key as it was.
		if (event.key === 'Tab') return (asking = false);
		event.preventDefault();
		event.stopPropagation();
		if (event.key === 'Escape') return (asking = false);
		const key = talkKeyOf(event);
		if (!key) return;
		callSettings.update({ talkKey: key });
		asking = false;
	}
	const key = $derived(callSettings.current.talkKey.label);
</script>

<div class="talk" data-testid="talk-choice">
	<!-- eslint-disable-next-line grim/dropdown-choice -- two ways to talk, both named, as in the mockup Trevor picked from (2026-12-22) -->
	<ChoiceGroup
		label={t('voice.talk.mode')}
		layout="joined"
		value={callSettings.current.talk}
		options={[
			{ value: 'open', label: t('voice.talk.open') },
			{ value: 'push', label: t('voice.talk.push') }
		]}
		onChange={(mode) => talk.choose(mode)}
	/>
	<div class="key">
		<span aria-hidden="true">{t('voice.talk.key')}</span>
		<Button
			disabled={!talk.on}
			aria-label={asking ? t('voice.talk.pressKey') : t('voice.talk.keyNow', { key })}
			data-testid="talk-key"
			onclick={() => (asking = true)}
			onkeydowncapture={take}
			onblur={() => (asking = false)}>{asking ? t('voice.talk.pressKey') : key}</Button
		>
	</div>
</div>

<style>
	.talk {
		display: grid;
		gap: var(--space-2);
	}
	.key {
		display: none;
	}
	@media (hover: hover) and (pointer: fine) {
		.key {
			display: flex;
			align-items: center;
			justify-content: space-between;
		}
	}
</style>
