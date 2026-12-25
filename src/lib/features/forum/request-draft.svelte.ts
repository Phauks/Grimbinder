/**
 * A request for the app being written: in the Feedback window (FeedbackDialog.svelte) or as a
 * new post on the forum's App requests board (PostForm.svelte). It is public, a post everyone in
 * the forum reads, or private, a report only its writer and the admins read; what only admins see
 * goes to them either way (core/forum/forum.ts `REQUEST_ASKS`).
 */
import { MAX_POST_TITLE, type RequestAsk } from '#lib/core/forum/forum.ts';
import { buildInfo } from '#lib/build-info.ts';
import { describeBuild } from '#lib/features/about/report-issue.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { AccountApiError } from '#lib/features/account/account-api.ts';
import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
import { scrubUrls } from '#lib/features/errors/app-error.ts';
import { reportOutbox } from '#lib/features/reports/outbox.svelte.ts';
import type { ReportStart } from '#lib/features/reports/report-dialog.svelte.ts';
import { reportGame, type ReportGame } from '#lib/features/reports/report-game.svelte.ts';
import { reportScript, type ReportScript } from '#lib/features/reports/report-script.svelte.ts';
import { askOf, KIND_OF, type ReportKind } from '#lib/core/protocol/reports/reports-protocol.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { forumAccess } from './forum-access.svelte.ts';
import { startPost } from './forum-api.ts';
import { forumRules } from './forum-rules.svelte.ts';

/** Where a sent request is: a post, a private request, or on this device until it can be sent. */
export type SentRequest = { post: number } | { request: number } | { waiting: string };

export class RequestDraft {
	ask = $state<RequestAsk>('fix');
	title = $state('');
	text = $state('');
	/** Asked for when signed out, as nobody can be answered here then. */
	contact = $state('');
	/** What it was asked to be; see `private`. */
	#hush = $state(false);
	page = $state('');
	/** The script on screen when it was begun, sent unless turned off. */
	script = $state.raw<ReportScript>();
	includeScript = $state(true);
	/**
	 * The game open then, sent only when turned on: it holds the players' names and the
	 * Storyteller's notes.
	 */
	game = $state.raw<ReportGame | 'too-large'>();
	includeGame = $state(false);
	/** Problem details, or what a screen sends along with its own request. */
	details = $state<string>();
	includeDetails = $state(true);
	readonly build = describeBuild(buildInfo);
	#kind: ReportKind | undefined;

	/** Starts over. Someone who can't post in the forum yet starts with it private. */
	begin(start: ReportStart = {}): void {
		this.#kind = start.kind;
		this.ask = askOf(start.kind ?? 'bug');
		this.title = start.title ?? '';
		this.text = start.body ?? '';
		this.contact = '';
		this.#hush = !forumAccess.mayRead || !account.user?.username;
		this.page = scrubUrls(location.pathname);
		this.script = reportScript();
		this.includeScript = true;
		this.game = reportGame();
		this.includeGame = false;
		this.details = start.details;
		this.includeDetails = true;
	}

	/** Kept between its writer and the admins; always, for whoever can't be in the forum. */
	get private(): boolean {
		return this.#hush || !forumAccess.mayRead;
	}
	/** Whether that can be changed here: it takes an account, and a yes to being old enough. */
	get canChoose(): boolean {
		return forumAccess.mayRead || forumAccess.bar === 'age';
	}
	async setPrivate(on: boolean): Promise<void> {
		if (on || (await ensureAdult('forum'))) this.#hush = on;
	}

	/** Problem details go with a fix, or with what the window was opened with them to ask. */
	get takesDetails(): boolean {
		return this.ask === 'fix' || (!!this.#kind && this.ask === askOf(this.#kind));
	}
	get sendsDetails(): boolean {
		return !!this.details && this.takesDetails && this.includeDetails;
	}
	get sendsGame(): boolean {
		return typeof this.game === 'object' && this.includeGame;
	}

	get ready(): boolean {
		return (
			this.title.trim() !== '' &&
			this.title.length <= MAX_POST_TITLE &&
			this.text.trim() !== '' &&
			(this.private || !!account.user?.username)
		);
	}

	/** What only the admins see. */
	#sent() {
		return {
			page: this.page,
			build: this.build,
			device: navigator.userAgent,
			...(this.sendsDetails && { details: this.details }),
			...(this.script &&
				this.includeScript && { script: this.script.json, scriptName: this.script.name }),
			...(typeof this.game === 'object' && this.includeGame && { game: this.game.json })
		};
	}

	/** Sends it; undefined when its writer turned the forum's rules down, and throws why not. */
	async send(): Promise<SentRequest | undefined> {
		const { ask } = this;
		const [title, text] = [this.title.trim(), this.text.trim()];
		if (this.private) {
			// The kind it was opened as says more, while it still asks for the same.
			const kind = this.#kind && askOf(this.#kind) === ask ? this.#kind : KIND_OF[ask];
			const contact = account.status === 'signed-in' ? '' : this.contact.trim();
			const result = await reportOutbox.send({
				kind,
				title,
				body: text,
				...(contact && { contact }),
				...this.#sent()
			});
			if (result.status === 'refused') throw new Error(t('reports.sendFailedDetail'));
			return result.status === 'sent' ? { request: result.id } : { waiting: result.sendId };
		}
		const post = { board: 'requests', ask, title, text, sent: this.#sent() } as const;
		try {
			return { post: (await startPost(post)).post.n };
		} catch (e) {
			// The rules aren't accepted yet, or changed: asked now, over the form.
			if (!(e instanceof AccountApiError && e.status === 409)) throw e;
			forumRules.accepted = false;
			return (await forumRules.ready()) ? { post: (await startPost(post)).post.n } : undefined;
		}
	}
}
