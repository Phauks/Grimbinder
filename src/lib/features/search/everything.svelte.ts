/**
 * All that the search in a page's bar looks through (Trevor, 2026-12-28): the menu's pages,
 * settings, the Workshop, this device's Library, friends and groups, the forum, and the help
 * (rulebook, FAQ and Features). What was typed is looked for here on the device; only the forum
 * is asked, as its posts aren't kept here.
 */
import { resolve } from '$app/paths';
import type { GameData } from '#lib/core/data/index.ts';
import { rulebookTerms } from '#lib/core/rules/glossary.ts';
import { faqAnchor, faqGroups } from '#lib/features/about/faq.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { forumAccess } from '#lib/features/forum/forum-access.svelte.ts';
import { fetchPosts } from '#lib/features/forum/forum-api.ts';
import { boardName, postHref } from '#lib/features/forum/forum-text.ts';
import { profileHref } from '#lib/features/friends/friend-links.ts';
import { friends } from '#lib/features/friends/friends.svelte.ts';
import { glossaryDialog } from '#lib/features/glossary/glossary-dialog.svelte.ts';
import { groups } from '#lib/features/groups/groups.svelte.ts';
import { KIND_ICONS } from '#lib/features/library/kind-icons.ts';
import { LibraryContents, loadLibrary } from '#lib/features/library/library-contents.svelte.ts';
import { libraryItemHref } from '#lib/features/library/library-link.ts';
import { gameRuleset } from '#lib/features/reference/game-words.svelte.ts';
import { settingsDialog } from '#lib/features/settings/settings-dialog.svelte.ts';
import { searchSettings, type SettingEntry } from '#lib/features/settings/settings-search.ts';
import { navGroups } from '#lib/features/shell/nav-groups.ts';
import { navHref } from '#lib/features/shell/nav.ts';
import { featureHref, SHOWCASE_GROUPS } from '#lib/features/showcase/showcase-items.ts';
import { workshopList } from '#lib/features/workshop/workshop-list.svelte.ts';
import { kindIcon } from '#lib/features/workshop/workshop-text.ts';
import type { MessageKey } from '#lib/i18n/catalog.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { matching, type Result, type ResultGroup } from './results.ts';

/** How long the typing pauses before the forum is asked, and the fewest letters it is asked for. */
const FORUM_WAIT_MS = 300;
const FORUM_LETTERS = 3;

/** The menu's and the Features page's words never take values. */
const say = (key: MessageKey): string => (t as (key: MessageKey) => string)(key);

export class Everything {
	/** Settings' own rows, once read (SettingsIndex). */
	settings = $state.raw<readonly SettingEntry[]>();
	#data = $state.raw<GameData>();
	readonly #library = new LibraryContents(() => this.#data);
	/** What the forum found, and for which words. */
	#posts = $state.raw<{ query: string; results: Result[] }>({ query: '', results: [] });
	#timer: ReturnType<typeof setTimeout> | undefined;

	/** Fetches what isn't here yet, as the search opens. A list that can't be had is left out. */
	load(): void {
		void workshopList.load();
		loadLibrary().then(
			(data) => (this.#data = data),
			() => {}
		);
		if (account.status !== 'signed-in') return;
		if (!friends.data) void friends.load();
		if (!groups.data) void groups.load();
	}

	/** Asks the forum for these words once the typing pauses. */
	askForum(query: string): void {
		clearTimeout(this.#timer);
		const asked = query.trim();
		if (!forumAccess.mayRead || asked.length < FORUM_LETTERS) return;
		this.#timer = setTimeout(() => {
			fetchPosts({ search: asked, page: 1 }).then(
				({ posts }) => {
					// Typed on meanwhile: its own answer comes.
					if (asked !== this.#lastAsked) return;
					this.#posts = {
						query: asked,
						results: posts
							.filter((post) => post.title)
							.map((post) => ({
								id: `post:${post.n}`,
								icon: 'forum',
								name: post.title,
								where: boardName(post.board),
								href: postHref(post.n)
							}))
					};
				},
				() => {}
			);
		}, FORUM_WAIT_MS);
		this.#lastAsked = asked;
	}
	#lastAsked = '';

	stop(): void {
		clearTimeout(this.#timer);
	}

	readonly #pages = $derived<Result[]>(
		navGroups()
			.flat()
			.flatMap((section) =>
				section.items.map((item) => ({
					id: `page:${item.id}`,
					icon: item.icon,
					name: say(item.label),
					where: say(section.label),
					href: navHref(item.path)
				}))
			)
	);

	readonly #workshop = $derived<Result[]>(
		[...workshopList.items]
			.sort((a, b) => b.downloads - a.downloads)
			.map((item) => ({
				id: `item:${item.id}`,
				icon: kindIcon(item.kind),
				name: item.name,
				where: item.author,
				words: `${item.author} ${item.tags.join(' ')}`,
				href: resolve('/workshop/[id]', { id: item.id })
			}))
	);

	readonly #mine = $derived<Result[]>(
		this.#library.items.map((item) => ({
			id: `library:${item.key}`,
			icon: KIND_ICONS[item.kind],
			name: item.name,
			where: t(`library.kindName.${item.kind}`),
			words: item.sub,
			href: libraryItemHref(item.key)
		}))
	);

	readonly #people = $derived<Result[]>([
		...(friends.data?.friends ?? []).flatMap(({ id, username }) =>
			username
				? [
						{
							id: `friend:${id}`,
							icon: 'account' as const,
							name: username,
							where: t('search.friend'),
							href: profileHref(username)
						}
					]
				: []
		),
		...(groups.data ?? []).map((group) => ({
			id: `group:${group.code}`,
			icon: 'groups' as const,
			name: group.name,
			where: t('search.group'),
			href: resolve('/groups/[code]', { code: group.code })
		}))
	]);

	readonly #help = $derived<Result[]>([
		...rulebookTerms(gameRuleset()).map((term) => ({
			id: `term:${term.id}`,
			icon: 'glossary' as const,
			name: term.term,
			where: t('glossary.title'),
			words: term.variants.join(' '),
			open: () => glossaryDialog.show(term.id)
		})),
		...faqGroups()
			.flatMap((group) => group.questions)
			.map(({ question, answer }) => ({
				id: `faq:${question}`,
				icon: 'faq' as const,
				name: question,
				where: t('shell.faq'),
				words: answer,
				href: `${resolve('/faq')}#${faqAnchor(question)}` as const
			})),
		...SHOWCASE_GROUPS.flatMap((group) => group.items).map((item) => ({
			id: `feature:${item.id}`,
			icon: item.icon,
			name: say(item.title),
			where: t('showcase.title'),
			words: say(item.line),
			href: featureHref(item.id)
		}))
	]);

	/** What the words find, a group for each part of the app, those with nothing left out. */
	find(query: string): ResultGroup[] {
		if (!query.trim()) return [];
		const settings = searchSettings(this.settings ?? [], query).map(
			({ section, sectionLabel, label, index }): Result => ({
				id: `setting:${section}:${index}`,
				icon: 'settings',
				name: label,
				where: sectionLabel,
				open: () => settingsDialog.showSetting(section, label)
			})
		);
		const found: ResultGroup[] = [
			{ id: 'pages', label: t('search.pages'), results: matching(this.#pages, query) },
			{ id: 'settings', label: t('settings.title'), results: settings },
			{ id: 'library', label: t('shell.navLibrary'), results: matching(this.#mine, query) },
			{
				id: 'workshop',
				label: t('shell.navSectionWorkshop'),
				results: matching(this.#workshop, query),
				loading: workshopList.status === 'loading'
			},
			{ id: 'people', label: t('search.people'), results: matching(this.#people, query) },
			{ id: 'help', label: t('search.help'), results: matching(this.#help, query) },
			// Last, as its answer comes after the rest and moves nothing.
			{
				id: 'forum',
				label: t('forum.title'),
				results: this.#posts.query === query.trim() ? this.#posts.results : []
			}
		];
		return found.filter((group) => group.results.length > 0 || group.loading);
	}
}
