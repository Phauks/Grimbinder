<script lang="ts">
	import { goto } from '$app/navigation';
	import type { ForumPostRequest } from '#lib/core/forum/forum.ts';
	import { postHref } from '#lib/features/forum/forum-text.ts';
	import PostForm from '#lib/features/forum/PostForm.svelte';
	import { postUnderRules } from '#lib/features/forum/post-under-rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { offerToast } from '#lib/ui/primitives/toaster.ts';

	/**
	 * A question for the forum's Rulings board, already written in its form, for when nobody from
	 * the general public can be asked (Trevor, 2026-12-31). The game's own players can read the
	 * forum, so the form says so.
	 */
	interface Props {
		open?: boolean;
		start: Partial<ForumPostRequest>;
		onPosted: () => void;
	}
	let { open = $bindable(false), start, onPosted }: Props = $props();

	async function send(post: ForumPostRequest): Promise<void | false> {
		const n = await postUnderRules(post);
		if (n === undefined) return false;
		onPosted();
		offerToast(t('rulings.forum.posted'), t('rulings.forum.open'), () => {
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- postHref resolves it
			void goto(postHref(n));
		});
	}
</script>

<PostForm bind:open {start} note={t('rulings.forum.players')} onSend={send} />
