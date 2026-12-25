<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';

	/**
	 * Private talk: asks someone to talk apart in the call, or into the talk this device is in.
	 * In place but off where it can't be asked now: at night in most games, while they have yet to
	 * answer, or with nobody there.
	 */
	interface Props {
		call: VoiceCall;
		/** Whom to ask, by speaker id; none for a seat with nobody in the room. */
		who: string | undefined;
		/** Asked: the wait shows over the board (TalkAskCard). */
		onsent?: () => void;
	}
	let { call, who, onsent }: Props = $props();
	const talks = $derived(call.view?.talks);
	const invited = $derived(!!who && !!talks?.mine?.invited.includes(who));
	const here = $derived(!!who && !!talks?.mine?.people.includes(who));
	function ask() {
		if (!who) return;
		call.control({ type: 'voice-talk', do: 'invite', members: [who] });
		onsent?.();
	}
</script>

<Button icon="lock" disabled={!who || !talks?.may || invited || here} onclick={ask}
	>{t(invited ? 'voice.talk.invited' : 'voice.talk.title')}</Button
>
