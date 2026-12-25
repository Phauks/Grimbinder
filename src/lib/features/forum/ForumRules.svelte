<script lang="ts">
	import { onDestroy } from 'svelte';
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
/>
