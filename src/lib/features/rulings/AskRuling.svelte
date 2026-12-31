<script lang="ts">
	import type { OpenGame } from '#lib/features/game/session.svelte.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { forumAccess } from '#lib/features/forum/forum-access.svelte.ts';
	import { nameOf } from '#lib/features/messages/chat-view.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import TextListField from '#lib/ui/primitives/TextListField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { draftFor, rememberGame } from './ask-draft.svelte.ts';
	import RulingPeople from './RulingPeople.svelte';
	import {
		cleanPicks,
		cleanRulingText,
		MAX_BOARD,
		MAX_PICK,
		MAX_PICKS,
		MAX_QUESTION
	} from '#lib/core/protocol/rulings/rulings-protocol.ts';
	import { boardToSend, forumPost, gameFacts } from './rulings-text.ts';
	import { rulings } from './rulings.svelte.ts';

	/** Asking how to rule: the question, what may be answered, the board or not, and to whom. */
	let { game, wide }: { game: OpenGame; wide: boolean } = $props();

	const draft = $derived(draftFor(game.game.gameId));
	const facts = $derived(gameFacts(game));
	const board = $derived(boardToSend(game));
	const tooBig = $derived(board.length > MAX_BOARD);
	const picks = $derived(cleanPicks(draft.picks));
	let choosing = $state(false);
	let posting = $state(false);
	let busy = $state(false);
	const ready = $derived(
		!!cleanRulingText(draft.text, MAX_QUESTION) &&
			!!picks &&
			(draft.to.length > 0 || draft.strangers > 0)
	);
	const names = $derived([
		...(draft.strangers ? [t('rulings.public')] : []),
		...draft.to.map(nameOf)
	]);

	async function toForum(): Promise<void> {
		posting = await ensureAdult('forum');
	}

	async function ask(): Promise<void> {
		if (!ready || busy) return;
		busy = true;
		const { gameId } = game.game;
		try {
			await rulings.ask(
				{ text: draft.text, picks: picks ?? [], ...facts },
				{ to: draft.to.map(({ id }) => id), public: draft.strangers > 0 },
				roomHost().code,
				draft.grim && !tooBig ? board : undefined
			);
			if (rulings.open) rememberGame(rulings.open.id, gameId);
			draft.clear();
		} catch (e) {
			toast(t('rulings.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			busy = false;
		}
	}
</script>

<form
	data-testid="ask-ruling"
	onsubmit={(event) => {
		event.preventDefault();
		void ask();
	}}
>
	<TextField
		label={t('rulings.question')}
		multiline
		rows={4}
		maxlength={MAX_QUESTION}
		bind:value={draft.text}
	/>
	<TextListField
		label={t('rulings.picks')}
		values={draft.picks}
		maxlength={MAX_PICK}
		max={MAX_PICKS}
		onChange={(values) => (draft.picks = values)}
		rowLabel={(number) => t('rulings.pick', { number })}
		removeLabel={(number) => t('rulings.pick.remove', { number })}
		addLabel={t('rulings.pick.add')}
	/>
	<Toggle
		label={t('rulings.grim')}
		description={t(tooBig ? 'rulings.grim.tooBig' : 'rulings.grim.line')}
		checked={draft.grim && !tooBig}
		disabled={tooBig}
		onChange={(on) => (draft.grim = on)}
	/>
	<div class="to">
		<span class="label" id="ruling-to">{t('rulings.to')}</span>
		<Button
			variant="field"
			icon="players"
			align="start"
			aria-describedby="ruling-to"
			data-testid="ruling-choose-people"
			onclick={() => (choosing = true)}
			><span class="names">{names.length ? intl.list(names) : t('rulings.to.none')}</span></Button
		>
	</div>
	<Button type="submit" variant="accent" icon="shareGrim" disabled={!ready || busy}
		>{draft.strangers
			? t('rulings.askUpTo', { count: draft.to.length + draft.strangers })
			: draft.to.length
				? t('rulings.ask', { count: draft.to.length })
				: t('rulings.askNobody')}</Button
	>
</form>

<RulingPeople
	bind:open={choosing}
	{wide}
	room={roomHost().code}
	gameId={facts.gameId}
	picked={draft.to}
	strangers={draft.strangers}
	confirmLabel={t('rulings.people.done')}
	onForum={forumAccess.bar === 'closed' ? undefined : () => void toForum()}
	onPick={(people, strangers) => {
		draft.to = people;
		draft.strangers = strangers;
	}}
/>

<LazyDialog
	load={() => import('./RulingForumPost.svelte')}
	bind:open={posting}
	start={forumPost(draft.text, picks ?? [], facts)}
	onPosted={() => draft.clear()}
/>

<style>
	form,
	.to {
		display: grid;
		gap: var(--space-3);
		min-width: 0;
	}
	.to {
		gap: var(--space-1);
	}
	.label {
		color: var(--on-surface-muted);
		font-family: var(--font-control);
	}
	/* One line however many are picked, so nothing under it moves. */
	.names {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
