<script lang="ts">
	import { onMount } from 'svelte';
	import type { Command } from '#lib/core/engine/index.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import type { OpenGame } from '#lib/features/game/session.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import AskRuling from './AskRuling.svelte';
	import OpenRuling from './OpenRuling.svelte';
	import RulingAnswer from './RulingAnswer.svelte';
	import { rulings } from './rulings.svelte.ts';

	/**
	 * Rulings in the Storyteller's pane (plan M159, Trevor 2026-12-23): asking friends and groups
	 * how to rule, their answers, and the questions asked before.
	 */
	interface Props {
		game: OpenGame;
		run: (command: Command) => boolean;
		/** The pane is beside the board, so what opens over it is a dialog, not a sheet. */
		wide: boolean;
	}
	let { game, run, wide }: Props = $props();

	const open = $derived(rulings.open);
	onMount(() => void rulings.load());
</script>

<div class="rulings">
	{#if account.status !== 'signed-in'}
		<p class="line">{t('rulings.signedOut')}</p>
		<Button
			icon="account"
			disabled={account.status === 'checking'}
			onclick={() => ensureSignedIn(t('rulings.signedOut'))}>{t('rulings.signIn')}</Button
		>
	{:else if !rulings.data}
		<p class="line">{rulings.error || t('friends.loading')}</p>
	{:else}
		{#if open}
			{#key open.id}<OpenRuling {game} {run} {wide} asked={open} />{/key}
		{:else}
			<AskRuling {game} {wide} />
		{/if}
		<Collapsible
			title={t('rulings.before')}
			count={rulings.before.length}
			storageKey="rulings-before"
			defaultOpen={false}
		>
			{#each rulings.before as asked (asked.id)}
				<article class="before">
					<p>{asked.text}</p>
					<p class="line">
						{asked.state === 'ruled' && asked.ruling
							? t('rulings.ruled', { ruling: asked.ruling })
							: t('rulings.closed')}
					</p>
					{#each asked.answers as answer (answer.line)}<RulingAnswer
							id={asked.id}
							{answer}
						/>{/each}
				</article>
			{:else}<NoneState icon="faq" text={t('none.questions')} />{/each}
		</Collapsible>
	{/if}
</div>

<style>
	.rulings {
		display: grid;
		gap: var(--space-3);
		min-width: 0;
		padding-block-end: var(--space-3);
	}
	p {
		margin: 0;
		line-height: calc(1.4 * var(--line-spacing));
		overflow-wrap: anywhere;
	}
	.line {
		color: var(--on-surface-muted);
	}
	.before {
		padding-block: var(--space-2);
	}
	.before + .before {
		border-top: var(--border-width) solid var(--border);
	}
</style>
