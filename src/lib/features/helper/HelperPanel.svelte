<script lang="ts" generics="Form">
	import { resolve } from '$app/paths';
	import type { Snippet } from 'svelte';
	import { HELPER_LIMITS } from '#lib/core/helper/helper.ts';
	import { HELPER_ASKS } from '#lib/core/payments/plans.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Spinner from '#lib/ui/primitives/Spinner.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { account } from '#lib/features/account/account.svelte.ts';
	import type { HelperTalk } from './helper-talk.svelte.ts';

	/**
	 * The Helper beside a builder's form (Trevor, 2026-12-23, picked "A: Helper beside the
	 * form"): the talk, each draft with what the app runs of it and what is left to the host, and
	 * the field to ask in. The Character builder and the Game designer both show this one; each
	 * says how its drafts look and what using one does.
	 */
	interface Props {
		talk: HelperTalk<Form>;
		/** What the builder holds now, for Undo. */
		form: Form;
		/** The same as the Helper reads it; none when there is nothing it can change yet. */
		sending: Record<string, unknown> | undefined;
		/** The game a character is for. */
		game?: string;
		/** A draft as the app shows it: a character's row, a game's name and description. */
		row: Snippet<[Record<string, unknown>]>;
		/** What of a draft the app runs, and what of it the host always does. */
		lines: (draft: Record<string, unknown>) => { runs: string[]; byHand: string[] };
		/** Puts a draft in the form, and says what the form then holds. */
		onUse: (draft: Record<string, unknown>) => Form;
		onUndo: (before: Form) => void;
	}
	let { talk, form, sending, game, row, lines, onUse, onUndo }: Props = $props();

	$effect(() => {
		void account.user?.id;
		void talk.load();
	});

	const canAsk = $derived(!!talk.status?.allowed && talk.status.left > 0 && !talk.asking);
	const placeholder = $derived(t(talk.said.length ? 'helper.ask.next' : 'helper.ask.first'));

	let end = $state<HTMLElement>();
	$effect(() => {
		if (talk.said.length || talk.asking) end?.scrollIntoView({ block: 'nearest' });
	});

	function send() {
		if (canAsk) void talk.ask(sending, game);
		return false;
	}
	function use(at: number, it: Record<string, unknown>) {
		const before = form;
		talk.putIn(at, before, onUse(it));
	}
	function undo() {
		const before = talk.takeOut();
		if (before !== undefined) onUndo(before);
	}
</script>

{#snippet list(title: string, icon: 'check' | 'assistance', items: string[])}
	<section>
		<h3><Icon name={icon} /> {title}</h3>
		<ul>
			{#each items as item, i (i)}<li>{item}</li>{:else}<NoneState as="li" />{/each}
		</ul>
	</section>
{/snippet}

<section class="helper" aria-label={t('helper.title')} data-testid="helper">
	{#if talk.status && !talk.status.allowed}
		<p>{t(`helper.pro.${talk.kind}`)}</p>
		<p class="muted">{t('helper.pro')}</p>
		<Button variant="accent" href={resolve('/plans')}>{t('helper.pro.plans')}</Button>
	{:else}
		<div class="talk" role="log" aria-label={t('helper.title')}>
			{#if !talk.said.length}<p class="muted">{t(`helper.start.${talk.kind}`)}</p>{/if}
			{#each talk.said as said, at (at)}
				{#if said.by === 'person'}
					<p class="mine">{said.text}</p>
				{:else}
					{#if said.text}<p>{said.text}</p>{/if}
					{#if said.draft}
						{@const it = said.draft}
						{@const list_ = lines(it)}
						{@const used = talk.isIn(at, form)}
						<div class="draft" data-testid="helper-draft">
							{@render row(it)}
							{@render list(t('helper.runs'), 'check', list_.runs)}
							{@render list(t('helper.byHand'), 'assistance', [...list_.byHand, ...said.byHand])}
							<div class="row">
								<Button
									variant={used ? 'quiet' : 'accent'}
									disabled={used}
									onclick={() => use(at, it)}>{t(used ? 'helper.inForm' : 'helper.use')}</Button
								>
								<Button variant="quiet" icon="undo" disabled={!used} onclick={undo}
									>{t('helper.undo')}</Button
								>
							</div>
						</div>
					{/if}
				{/if}
			{/each}
			{#if talk.asking}<p class="muted"><Spinner /> {t('helper.writing')}</p>{/if}
			<div bind:this={end}></div>
		</div>
		<div class="bottom">
			<!-- Reserved room, so a problem never moves the field. -->
			<p class="problem" role="status" data-testid="helper-problem">{talk.problem}</p>
			<div class="ask">
				<TextField
					label={placeholder}
					hideLabel
					{placeholder}
					multiline
					autogrow
					rows={2}
					bind:value={talk.text}
					maxlength={HELPER_LIMITS.text}
					disabled={!talk.status?.allowed}
					oncommit={send}
					testid="helper-field"
				/>
				<IconButton
					icon="forward"
					label={t('helper.send')}
					outlined
					disabled={!canAsk || !talk.text.trim()}
					onclick={send}
				/>
			</div>
			<p class="foot">
				<span>{t('helper.check')}</span>
				<span
					>{talk.status
						? t('helper.left', { left: talk.status.left, most: HELPER_ASKS })
						: t('helper.most', { most: HELPER_ASKS })}</span
				>
			</p>
		</div>
	{/if}
</section>

<style>
	.helper,
	.talk {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		justify-items: start;
		gap: var(--space-3);
	}
	p {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.talk > .draft,
	.talk,
	.bottom {
		justify-self: stretch;
	}
	.mine {
		justify-self: end;
		max-width: 85%;
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-md);
		background: var(--chat-bubble-own);
		white-space: pre-line;
	}
	.draft {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-3);
		border: 1px solid var(--border); /* px-ok: hairline */
		border-radius: var(--radius-md);
		background: var(--surface);
	}
	h3 {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		margin: 0 0 var(--space-1);
		font-size: 0.9rem;
	}
	ul {
		margin: 0;
		padding-inline-start: 1.2em;
		font-size: 0.9rem;
	}
	li {
		overflow-wrap: anywhere;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	/* In view under a long talk, in the page's side column and in a phone's sheet. */
	.bottom {
		position: sticky;
		bottom: 0;
		display: grid;
		gap: var(--space-1);
		padding-bottom: var(--space-2);
		background: var(--helper-backdrop, var(--pin-background));
	}
	.ask {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: end;
		gap: var(--space-2);
	}
	.problem {
		min-height: 2lh;
		align-content: end;
		color: var(--evil-text);
		font-size: 0.9rem;
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0 var(--space-3);
		font-size: 0.8rem;
	}
	.foot,
	.muted {
		color: var(--on-surface-muted);
	}
</style>
