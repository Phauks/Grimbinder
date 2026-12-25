<script lang="ts">
	import PersonAvatar from '#lib/features/friends/PersonAvatar.svelte';
	import { nameOf } from '#lib/features/messages/chat-view.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import RulingBoardView from './RulingBoardView.svelte';
	import RulingMenu from './RulingMenu.svelte';
	import {
		cleanRulingText,
		MAX_WHY,
		QUESTION_LINE,
		type ReceivedRuling
	} from '#lib/core/protocol/rulings/rulings-protocol.ts';
	import { aboutGame } from './rulings-text.ts';
	import { rulings } from './rulings.svelte.ts';

	/** A question someone asked you, and your answer, which can change until they rule. */
	interface Props {
		ruling: ReceivedRuling;
		/** On a phone, back to the list. */
		onBack?: () => void;
		onAnswered: () => void;
	}
	let { ruling, onBack, onAnswered }: Props = $props();

	// The answer sent before, then as changed here; the page draws each question afresh.
	// svelte-ignore state_referenced_locally
	let pick = $state(ruling.mine?.pick ?? '');
	// svelte-ignore state_referenced_locally
	let why = $state(ruling.mine?.why ?? '');
	let busy = $state(false);
	const open = $derived(ruling.state === 'open');
	const words = $derived(cleanRulingText(why, MAX_WHY));
	const changed = $derived(
		pick !== (ruling.mine?.pick ?? '') || words !== (ruling.mine?.why ?? '')
	);
	const ready = $derived(open && changed && (ruling.picks.length ? !!pick : !!words));

	async function send(): Promise<void> {
		if (!ready || busy) return;
		busy = true;
		try {
			await rulings.answer(ruling.id, pick, words);
			onAnswered();
		} catch (e) {
			toast(t('rulings.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			busy = false;
		}
	}
</script>

<article data-testid="received-ruling">
	<header>
		{#if onBack}<IconButton icon="back" label={t('rulings.back')} onclick={onBack} />{/if}
		<span class="face"><PersonAvatar person={ruling.by} /></span>
		<span class="by"
			><b>{nameOf(ruling.by)}</b><small
				>{[ruling.stranger && t('rulings.public'), aboutGame(ruling)]
					.filter(Boolean)
					.join(' · ')}</small
			></span
		>
		<RulingMenu id={ruling.id} line={QUESTION_LINE} by={ruling.by} text={ruling.text} />
	</header>
	<p class="question">{ruling.text}</p>
	{#if ruling.state !== 'open'}
		<p class="ruled" data-testid="how-ruled">
			{ruling.ruling ? t('rulings.ruled', { ruling: ruling.ruling }) : t('rulings.closed')}
		</p>
	{/if}
	{#if ruling.board}<RulingBoardView id={ruling.id} />{/if}
	<form
		onsubmit={(event) => {
			event.preventDefault();
			void send();
		}}
	>
		{#if ruling.picks.length}
			<ChoiceGroup
				label={t('rulings.answer')}
				layout="joined"
				value={pick}
				disabled={!open}
				options={ruling.picks.map((value) => ({ value, label: value }))}
				onChange={(value) => (pick = value)}
			/>
		{/if}
		<TextField
			label={t(ruling.picks.length ? 'rulings.why' : 'rulings.answer')}
			multiline
			rows={3}
			maxlength={MAX_WHY}
			disabled={!open}
			bind:value={why}
		/>
		<Button type="submit" variant="accent" icon="shareGrim" disabled={!ready || busy}
			>{t('rulings.send')}</Button
		>
	</form>
</article>

<style>
	article,
	form {
		display: grid;
		gap: var(--space-3);
		min-width: 0;
	}
	header {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.face {
		display: grid;
		flex: none;
		inline-size: 2.25rem;
		block-size: 2.25rem;
	}
	.by {
		display: grid;
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	small {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	p {
		margin: 0;
		line-height: calc(1.4 * var(--line-spacing));
	}
	.question {
		font-size: 1.15rem;
		overflow-wrap: anywhere;
		white-space: pre-line;
	}
	.ruled {
		color: var(--heading);
		font-weight: var(--font-control-weight);
	}
</style>
