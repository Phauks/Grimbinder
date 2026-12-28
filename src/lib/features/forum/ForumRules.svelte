<script lang="ts">
	import { onDestroy } from 'svelte';
	import { resolve } from '$app/paths';
	import { FORUM_RULES_AT } from '#lib/core/forum/forum.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import AcceptRulesSheet from '#lib/features/join-rules/AcceptRulesSheet.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { acceptForumRules } from './forum-api.ts';
	import { forumRules } from './forum-rules.svelte.ts';

	/**
	 * The forum's rules, to read from its (i) or to accept before writing (forum-rules.svelte.ts).
	 * Mounted once, in errors/ErrorNotice, as the Feedback window asks for them on any screen.
	 */
	let { open = $bindable() }: { open?: boolean } = $props();
	let busy = $state(false);

	/**
	 * The sections of the Terms about how people treat each other (Trevor, 2026-12-28: "the forum
	 * rules should link to terms and conditions"), each named after its heading there. They open
	 * in a tab of their own, as a half-written post may be under this.
	 */
	const TERMS = [
		['not-allowed', 'forum.rules.notAllowed'],
		['words-we-stop', 'forum.rules.words'],
		['ask-for-removal', 'forum.rules.removal'],
		['what-we-may-do', 'forum.rules.mayDo']
	] as const;

	async function accept() {
		busy = true;
		try {
			await acceptForumRules();
			forumRules.settle(true);
		} catch (e) {
			toast(t('forum.failed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}
	onDestroy(() => forumRules.settle(false));
</script>

<AcceptRulesSheet
	bind:open={() => !!open, (next) => (next ? (open = true) : forumRules.settle(false))}
	name={t('forum.title')}
	rules={{ text: t('forum.rules.text'), at: FORUM_RULES_AT }}
	{busy}
	acceptLabel={t('forum.rules.accept')}
	onAccept={forumRules.asking ? () => void accept() : undefined}
>
	{#snippet more()}
		<div class="terms" data-testid="forum-terms">
			<p>{t('forum.rules.terms')}</p>
			<ul>
				{#each TERMS as [id, words] (id)}
					<li>
						<a href="{resolve('/terms')}#{id}" target="_blank" rel="noopener">{t(words)}</a>
					</li>
				{/each}
			</ul>
		</div>
	{/snippet}
</AcceptRulesSheet>

<style>
	p,
	ul {
		margin: 0;
	}
	ul {
		padding: 0;
		list-style: none;
	}
	a {
		display: flex;
		align-items: center;
		min-block-size: var(--tap-target);
	}
</style>
