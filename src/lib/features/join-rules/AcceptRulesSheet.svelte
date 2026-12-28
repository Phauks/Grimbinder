<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { JoinRules } from '#lib/core/join-rules/join-rules.ts';
	import type { SlowTerms } from '#lib/core/sync/slow-game.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import JoinRulesView from './JoinRulesView.svelte';

	/**
	 * The rules to accept before joining (Trevor picked A, 2026-12-19: a Rules sheet at the
	 * moment of joining): a sheet on a phone, a centred panel on a laptop, the same for asking to
	 * join a group, joining a public game and joining a listed room by its code. Cancel keeps the
	 * person out; Accept runs `onAccept` with the rules, whose time the server checks. A game
	 * tagged Recorded or streamed says so first, and Accept is agreeing to it too (Trevor,
	 * 2026-12-24: "consent before joining"); such a game may have no rules. Agreeing is never a
	 * yes to recording or streaming this person: the app asks each of them for that itself. A slow
	 * game says what it keeps first (plan M198), also to people already in a room it came to
	 * (`here`), where Cancel leaves.
	 */
	interface Props {
		open?: boolean;
		/** The group's or game's name. */
		name: string;
		rules: JoinRules | undefined;
		/** The game is recorded or streamed: joining agrees to it. */
		recorded?: boolean;
		/** What a slow game keeps, and whether someone else may come to run it. */
		slow?: SlowTerms;
		/** This device is in the room already: staying is the choice. */
		here?: boolean;
		/** Asking to join a group, which its owner answers, or joining a game. */
		ask?: boolean;
		busy?: boolean;
		/** Accept's own words, for what isn't joined (the forum). */
		acceptLabel?: string;
		/** Left out to only read them: accepted before. */
		onAccept?: (rules: JoinRules | undefined) => void;
		onCancel?: () => void;
		/** Under the rules: where the others that apply are. */
		more?: Snippet;
	}

	let {
		open = $bindable(false),
		name,
		rules,
		recorded = false,
		slow = {},
		here = false,
		ask = false,
		busy = false,
		acceptLabel,
		onAccept,
		onCancel,
		more
	}: Props = $props();

	const asks = $derived(!!rules || recorded || !!slow.slow);
	const title = $derived(
		rules ? 'join-rules.title' : recorded ? 'join-rules.recordedTitle' : 'join-rules.slowTitle'
	);
	const confirm = $derived(
		here
			? 'join-rules.stay'
			: ask
				? 'join-rules.acceptAsk'
				: recorded || !rules
					? 'join-rules.agree'
					: 'join-rules.accept'
	);
</script>

<BottomSheet bind:open title={t(title)} description={name || undefined}>
	<div class="body" data-testid="accept-rules">
		{#if recorded}
			<p class="recorded" data-testid="accept-recorded">
				<Icon name="recording" />
				<span>{t('join-rules.recorded')}</span>
			</p>
		{/if}
		{#if slow.slow}
			<div class="slow" data-testid="accept-slow">
				<p>{t('join-rules.slow')}</p>
				{#if slow.standIn}<p>{t('join-rules.standIn')}</p>{/if}
			</div>
		{/if}
		{#if rules}<JoinRulesView {rules} />{/if}
		{@render more?.()}
		{#if onAccept}
			<ModalActions
				onCancel={() => {
					open = false;
					onCancel?.();
				}}
				onConfirm={() => asks && onAccept(rules)}
				disabled={!asks || busy}
				confirmLabel={acceptLabel ?? t(confirm)}
				confirmIcon="check"
			/>
		{/if}
	</div>
</BottomSheet>

<style>
	.body {
		display: grid;
		gap: var(--space-4);
	}

	.slow {
		display: grid;
		gap: var(--space-2);
	}

	.slow p {
		margin: 0;
	}

	.recorded {
		display: flex;
		gap: var(--space-2);
		align-items: start;
		margin: 0;
	}
</style>
