/**
 * The forum's list: the place its address names (forum-place.ts), and the page shown for it. Kept
 * while the app is open, so coming back from a post finds the same page at once.
 */
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';
import type { ForumList } from '#lib/core/forum/forum.ts';
import { errorMessage } from '#lib/features/errors/app-error.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { fetchPosts } from './forum-api.ts';
import { FIRST_PLACE, placeHash, readPlace, type ListPlace } from './forum-place.ts';
import { forumRules } from './forum-rules.svelte.ts';

const SEARCH_WAIT_MS = 300;

class ForumListState {
	/** What the list is asked for. */
	place = $state.raw<ListPlace>(FIRST_PLACE);
	/** The search box's words, which the list follows once the typing pauses. */
	search = $state('');
	data = $state.raw<ForumList>();
	/** Another page is on its way, over the one shown. */
	busy = $state(false);
	/** Why there is nothing to show. */
	failed = $state<string>();
	private asked = 0;
	private timer: ReturnType<typeof setTimeout> | undefined;
	/** The first page's time, which its later pages are asked for with. */
	private held: { of: string; asOf: number } | undefined;

	/** The list as it was left, for a link back to it. */
	get href(): ResolvedPathname {
		// The page's own address still, with a place in it.
		return (resolve('/forum') + placeHash(this.place)) as ResolvedPathname;
	}

	/** Goes back to the list as it was left. */
	back(): Promise<void> {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- href resolves it
		return goto(this.href);
	}

	/** Shows what the address names; `fresh` when the page has just opened. */
	open(hash: string, fresh: boolean): void {
		const place = readPlace(hash);
		const same = placeHash(place) === placeHash(this.place);
		if (same && !fresh) return;
		if (!same) {
			this.place = place;
			this.search = place.search ?? '';
			if (fresh) this.data = undefined;
		}
		void this.load();
	}

	/** True once the page asked for is shown. */
	async load(): Promise<boolean> {
		const asked = ++this.asked;
		clearTimeout(this.timer);
		const { place } = this;
		const of = placeHash({ ...place, page: 1 });
		this.busy = true;
		try {
			const data = await fetchPosts({
				...place,
				...(this.held?.of === of && { asOf: this.held.asOf })
			});
			// A slower answer to an earlier question never replaces a newer one.
			if (asked !== this.asked) return false;
			this.data = data;
			this.held = { of, asOf: data.asOf };
			this.failed = undefined;
			forumRules.accepted = data.accepted;
			return true;
		} catch (e) {
			if (asked !== this.asked) return false;
			// The posts on screen stay.
			if (this.data) toast(t('forum.loadFailed'), errorMessage(e));
			else this.failed = errorMessage(e);
			return false;
		} finally {
			if (asked === this.asked) this.busy = false;
		}
	}

	/** Goes to a place, and its address after it; from the list's top once it is there. */
	private async go(place: ListPlace, typing = false): Promise<void> {
		this.place = place;
		const shown = this.load();
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- href resolves it
		await goto(this.href, { reset: false, replace: typing });
		if (await shown) window.scrollTo({ top: 0 });
	}

	/** Narrows the list, from its first page. */
	narrow(
		to:
			| Pick<ListPlace, 'board' | 'mine' | 'hidden'>
			| Pick<ListPlace, 'game'>
			| Pick<ListPlace, 'status'>
	): void {
		const place = { ...this.place, search: this.search, ...to, page: 1 };
		// App requests have a status in place of a game, and the filter takes its place.
		if (place.board === 'requests') place.game = undefined;
		else place.status = undefined;
		void this.go(place);
	}

	/** Looks for words once the typing pauses. */
	look(words: string): void {
		this.search = words;
		clearTimeout(this.timer);
		this.timer = setTimeout(
			() => void this.go({ ...this.place, search: words, page: 1 }, true),
			SEARCH_WAIT_MS
		);
	}

	turn(page: number): void {
		void this.go({ ...this.place, page });
	}

	/** The page is closing: words typed just before change no address any more. */
	leave(): void {
		clearTimeout(this.timer);
	}

	/** Shows every post again, newest first: after writing one, so it is there. */
	reset(): void {
		this.place = FIRST_PLACE;
		this.search = '';
		this.held = undefined;
	}

	/** Nobody's list is shown to the next account on this device. */
	forget(): void {
		this.asked++;
		this.busy = false;
		this.reset();
		this.data = undefined;
	}
}

export const forumList = new ForumListState();
