<script lang="ts">
	import { MAX_ANSWER } from '#lib/core/word-games/sounds-fishy.ts';
	import { sameWord } from '#lib/core/word-games/table.ts';
	import type { SoundsFishySeatView } from '#lib/core/word-games/sounds-fishy-party.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import type { Snippet } from 'svelte';

	/**
	 * One player's answer, sent once: a Red Herring types a fake, the True Blue Kipper's is the
	 * real one, already filled in. The field stays blank and off until they have seen their card,
	 * so a phone handed over doesn't show who the Kipper is.
	 */
	interface Props {
		me: SoundsFishySeatView;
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

	let { me, looked, progress, label, onsend, more }: Props = $props();
	let typed = $state('');
	const sent = $derived(me.answer !== undefined);
	const value = $derived(me.answer ?? (me.kipper && looked ? (me.real ?? '') : typed));
	/** They typed the real answer, which the Kipper gives. */
	const real = $derived(!me.kipper && !sent && sameWord(typed, me.real ?? ''));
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
	disabled={!looked || sent || me.kipper}
	invalid={real}
	enterkeyhint="send"
	oncommit={send}
	testid="sounds-fishy-answer"
/>
<p class="lead" data-testid="sounds-fishy-progress">
	{real ? t('word-games.thatIsReal') : progress}
</p>
<div class="actions">
	<Button variant="accent" disabled={!ready} onclick={send}>{label}</Button>
	{@render more?.()}
</div>
