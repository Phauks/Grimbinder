<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { gameHostBy } from '#lib/features/modes/game-host.ts';
	import type { OpenGame } from '#lib/features/game/session.svelte.ts';
	import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NoticeCard from '#lib/ui/layout/NoticeCard.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { noteInvited, wasInvited } from './invited.ts';
	import { knownGameId } from './known-games.ts';
	import { rulings } from './rulings.svelte.ts';

	/**
	 * Once a game ends, its Storyteller is asked whether to take the general public's questions
	 * about that game (Trevor, 2026-12-31: nobody had signed up, so there was nobody to ask). Once
	 * for each game on this device, and never for one they already take questions about.
	 */
	let { game }: { game: OpenGame } = $props();

	const ruleset = $derived(rulesetOf(game.game.script));
	const gameId = $derived(gameHostBy(ruleset) === 'app' ? undefined : knownGameId(ruleset.id));
	let answered = $state(untrack(() => !gameId || wasInvited(gameId)));
	let busy = $state(false);
	const data = $derived(rulings.data);
	/** Saying yes to the general public covers every game they know, so the card says so. */
	const others = $derived(!data?.public && !!data?.games.some((id) => id !== gameId));
	const taking = $derived(!!data?.public && !!gameId && data.games.includes(gameId));

	onMount(() => void rulings.load());

	function done(): void {
		if (gameId) noteInvited(gameId);
		answered = true;
	}

	async function join(): Promise<void> {
		if (!gameId || !data || busy) return;
		busy = true;
		try {
			if (await ensureAdult('public-rulings')) {
				if (!data.games.includes(gameId)) await rulings.know([...data.games, gameId]);
				if (!data.public) await rulings.agree('public', true);
			}
			done();
		} catch (e) {
			toast(t('rulings.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			busy = false;
		}
	}
</script>

{#if account.status === 'signed-in' && data && gameId && !answered && (!taking || busy)}
	<NoticeCard title={t('rulings.invite.title')} testid="ruling-invite" onClose={done}>
		<p>{t(others ? 'rulings.invite.lineAll' : 'rulings.invite.line', { game: ruleset.name })}</p>
		{#snippet actions()}
			<Button disabled={busy} onclick={done}>{t('rulings.invite.no')}</Button>
			<Button variant="accent" icon="check" disabled={busy} onclick={() => void join()}
				>{t('rulings.invite.yes')}</Button
			>
		{/snippet}
	</NoticeCard>
{/if}
