/**
 * The forum's list as it was left, so coming back from a post finds the same page, board and
 * search. Kept while the app is open.
 */
import type { ForumBoard, ForumList, RequestStatus } from '#lib/core/forum/forum.ts';
import { errorMessage } from '#lib/features/errors/app-error.ts';
import { fetchPosts } from './forum-api.ts';
import { forumRules } from './forum-rules.svelte.ts';

const SEARCH_WAIT_MS = 300;

class ForumListState {
	board = $state<ForumBoard>();
	game = $state<string>();
	/** Of App requests, only those this far. */
	status = $state<RequestStatus>();
	/** Only what reports hid, for admins. */
	hidden = $state(false);
	search = $state('');
	page = $state(1);
	data = $state.raw<ForumList>();
	/** Why the last load failed. */
	failed = $state<string>();
	private asked = 0;
	private timer: ReturnType<typeof setTimeout> | undefined;

	async load(): Promise<void> {
		const asked = ++this.asked;
		clearTimeout(this.timer);
		try {
			const data = await fetchPosts({
				board: this.board,
				game: this.game,
				status: this.status,
				search: this.search,
				hidden: this.hidden,
				page: this.page
			});
			// A slower answer to an earlier question never replaces a newer one.
			if (asked !== this.asked) return;
			this.data = data;
			this.page = data.page;
			this.failed = undefined;
			forumRules.accepted = data.accepted;
		} catch (e) {
			if (asked === this.asked) this.failed = errorMessage(e);
		}
	}

	/** Narrows the list, from its first page. */
	narrow(
		to: { board?: ForumBoard; hidden: boolean } | { game?: string } | { status?: RequestStatus }
	): void {
		if ('hidden' in to) {
			[this.board, this.hidden] = [to.board, to.hidden];
			// App requests have a status in place of a game, and the filter takes its place.
			if (to.board === 'requests') this.game = undefined;
			else this.status = undefined;
		}
		if ('status' in to) this.status = to.status;
		if ('game' in to) this.game = to.game;
		this.page = 1;
		void this.load();
	}

	/** Looks for words once the typing pauses. */
	look(words: string): void {
		this.search = words;
		this.page = 1;
		clearTimeout(this.timer);
		this.timer = setTimeout(() => void this.load(), SEARCH_WAIT_MS);
	}

	turn(page: number): void {
		this.page = page;
		void this.load();
	}

	/** Shows every post again, newest first: after writing one, so it is there. */
	reset(): void {
		this.board = this.game = this.status = undefined;
		this.hidden = false;
		this.search = '';
		this.page = 1;
	}

	/** Nobody's list is shown to the next account on this device. */
	forget(): void {
		this.asked++;
		this.reset();
		this.data = undefined;
	}
}

export const forumList = new ForumListState();
