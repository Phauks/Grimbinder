<script lang="ts">
	import { MAX_ANSWER } from '#lib/core/word-games/bluff.ts';
	import { sameWord } from '#lib/core/word-games/table.ts';
	import type { BluffSeatView } from '#lib/core/word-games/bluff-party.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import type { Snippet } from 'svelte';

	/**
	 * One player's answer, sent once: typed by whoever makes one up, and already filled in for the
	 * one with the real answer. The field stays blank and off until they have seen their card, so a
	 * phone handed over doesn't show who that is.
	 */
	interface Props {
		/** The game's id, for the tests. */
		id: string;
		me: BluffSeatView;
		/** They have held their card. */
		looked: boolean;
		/** How many have answered, under the field. */
		progress: string;
		/** The button that sends it. */
		label: string;
		onsend: (text: string) => void;
		/** Buttons under it. */
		more?: Snippet;
	}

	let { id, me, looked, progress, label, onsend, more }: Props = $props();
	let typed = $state('');
	const sent = $derived(me.answer !== undefined);
	const value = $derived(me.answer ?? (me.honest && looked ? (me.real ?? '') : typed));
	/** They typed the real answer, which another player gives. */
	const real = $derived(!me.honest && !sent && sameWord(typed, me.real ?? ''));
	const ready = $derived(looked && !sent && !!value.trim() && !real);

	const send = () => {
		if (ready) onsend(value);
	};
</script>

<TextField
	label={t('word-games.yourAnswer')}
	{value}
	oninput={(v) => (typed = v)}
	maxlength={MAX_ANSWER}
	disabled={!looked || sent || me.honest}
	invalid={real}
	enterkeyhint="send"
	oncommit={send}
	testid="{id}-answer"
/>
<p class="lead" data-testid="{id}-progress">
	{real ? t('word-games.thatIsReal') : progress}
</p>
<div class="actions">
	<Button variant="accent" disabled={!ready} onclick={send}>{label}</Button>
	{@render more?.()}
</div>
