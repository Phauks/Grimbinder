/**
 * News: posts the admins write, with a video to watch or without (plan M211; Trevor, 2026-12-27:
 * "where we can post the videos to be watched"). Apart from the Changelog, which lists every
 * change by itself. Anyone reads them, signed in or not.
 *
 *   GET    /api/news                   -> NewsList, the posts that are live, newest first
 *   GET    /api/news/file/<file>       a post's video, picture or captions
 *
 * For admins (404 to anyone else):
 *   GET    /api/admin/news             -> AdminNewsList, those waiting and the drafts too
 *   POST   /api/admin/news             SaveNews -> AdminNewsList
 *   POST   /api/admin/news/remove      { id } -> AdminNewsList
 *   POST   /api/admin/news/files       { type } -> NewsUpload
 *   PUT    /api/admin/news/files/<file>/<upload>/<part>  bytes -> NewsUploadPart
 *   POST   /api/admin/news/files/<file>/<upload>         { parts } -> {}
 *
 * A post goes live once its time has passed, worked out each time the list is read, so nothing
 * has to run at that minute.
 */

export const NEWS_API = '/api/news';
export const ADMIN_NEWS_API = '/api/admin/news';
export const ADMIN_NEWS_REMOVE_API = `${ADMIN_NEWS_API}/remove`;
export const ADMIN_NEWS_FILES_API = `${ADMIN_NEWS_API}/files`;

export const MAX_NEWS_TITLE = 100;
export const MAX_NEWS_TEXT = 10_000;
/** The oldest are never dropped by themselves; a new one is refused at this many. */
export const MAX_NEWS_POSTS = 1000;

/** What a post's file may be, by its ending, and what it is served as. */
export const NEWS_FILE_TYPES = {
	mp4: 'video/mp4',
	jpg: 'image/jpeg',
	vtt: 'text/vtt; charset=utf-8'
} as const;
export type NewsFileType = keyof typeof NEWS_FILE_TYPES;

/** A file is sent in parts of this size, the last one smaller: R2 takes none under 5 MB. */
export const NEWS_PART_BYTES = 8 * 1024 * 1024;
/** 1 GB. */
export const MAX_NEWS_PARTS = 128;

export interface NewsVideo {
	file: string;
	seconds: number;
	/** A smaller copy, for slow connections. */
	small?: string;
	captions?: string;
}

export interface NewsContent {
	title: string;
	/** Paragraphs apart by an empty line. */
	text: string;
	video?: NewsVideo;
	/** A still from its video, or a picture of its own. */
	picture?: string;
}

/** `at` is when it went live, or will. */
export interface NewsPost extends NewsContent {
	id: string;
	at: number;
}

/** As the admins see it: a draft has no time. */
export interface AdminNewsPost extends NewsContent {
	id: string;
	at: number | null;
}

export interface NewsList {
	posts: NewsPost[];
}
export interface AdminNewsList {
	posts: AdminNewsPost[];
	/** The server's clock, which says what is live. */
	now: number;
}

/** `now` leaves a post that is live already as it is. */
export type NewsTime = 'now' | number | null;

export interface SaveNews extends NewsContent {
	/** The post it changes; a new one without. */
	id?: string;
	at: NewsTime;
}

export interface NewsUpload {
	file: string;
	upload: string;
}
export interface NewsUploadPart {
	partNumber: number;
	etag: string;
}

/** A file's name: a random id, so one of a post that isn't live yet can't be guessed. */
const FILE = /^[0-9a-f]{32}\.(mp4|jpg|vtt)$/;

export const newsFileType = (file: unknown): NewsFileType | undefined =>
	typeof file === 'string' ? (FILE.exec(file)?.[1] as NewsFileType | undefined) : undefined;

export const newsFilePath = (file: string) => `${NEWS_API}/file/${file}`;

export const isNewsFileType = (value: unknown): value is NewsFileType =>
	typeof value === 'string' && Object.hasOwn(NEWS_FILE_TYPES, value);

/** Where a post's page is; also its id's shape. */
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_ID = 60;
export const isNewsId = (value: unknown): value is string =>
	typeof value === 'string' && value.length <= MAX_ID + 8 && ID.test(value);

/** An id made from the title, so its link says what it is; numbered where one has it already. */
export function newsId(title: string, taken: readonly string[]): string {
	const words = title
		.normalize('NFKD')
		.replace(/[\u0300-\u036f'’]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.slice(0, MAX_ID)
		.replace(/^-+|-+$/g, '');
	const base = words || 'post';
	let id = base;
	for (let n = 2; taken.includes(id); n++) id = `${base}-${n}`;
	return id;
}

const words = (value: unknown, most: number): string | undefined => {
	const text = typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : '';
	return text && text.length <= most ? text : undefined;
};

/** `undefined` for none, `null` for something that isn't one. */
function file(value: unknown, type: NewsFileType): string | undefined | null {
	if (value === undefined) return undefined;
	return newsFileType(value) === type ? (value as string) : null;
}

function readVideo(value: unknown): NewsVideo | undefined | null {
	if (value === undefined) return undefined;
	if (typeof value !== 'object' || value === null) return null;
	const asked = value as Record<string, unknown>;
	const video = file(asked.file, 'mp4');
	const small = file(asked.small, 'mp4');
	const captions = file(asked.captions, 'vtt');
	const { seconds } = asked;
	if (!video || small === null || captions === null) return null;
	if (typeof seconds !== 'number' || !(seconds >= 0 && seconds < 86_400)) return null;
	return {
		file: video,
		seconds: Math.round(seconds),
		...(small && { small }),
		...(captions && { captions })
	};
}

/** What an admin asked to save, or undefined when it isn't a post. */
export function readSaveNews(body: unknown): SaveNews | undefined {
	if (typeof body !== 'object' || body === null) return undefined;
	const asked = body as Record<string, unknown>;
	const title = words(asked.title, MAX_NEWS_TITLE);
	const text = words(asked.text, MAX_NEWS_TEXT);
	const video = readVideo(asked.video);
	const picture = file(asked.picture, 'jpg');
	const { id, at } = asked;
	const timed = at === 'now' || at === null || (Number.isSafeInteger(at) && (at as number) > 0);
	if (!title || !text || video === null || picture === null || !timed) return undefined;
	if (id !== undefined && !isNewsId(id)) return undefined;
	return {
		...(id !== undefined && { id }),
		title,
		text,
		at: at as NewsTime,
		...(video && { video }),
		...(picture && { picture })
	};
}

export const isLive = (post: Pick<AdminNewsPost, 'at'>, now: number): post is { at: number } =>
	post.at !== null && post.at <= now;

/** The posts anyone may read, newest first. */
export const liveNews = (posts: readonly AdminNewsPost[], now: number): NewsPost[] =>
	posts.filter((post): post is NewsPost => isLive(post, now)).sort((a, b) => b.at - a.at);

/** The rest, for the admins: the next to go live first, then the drafts. */
export const waitingNews = (posts: readonly AdminNewsPost[], now: number): AdminNewsPost[] =>
	posts
		.filter((post) => !isLive(post, now))
		.sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity) || a.title.localeCompare(b.title));

/** Every file a post shows. */
export const newsFiles = ({ video, picture }: NewsContent): string[] =>
	[video?.file, video?.small, video?.captions, picture].filter((one) => one !== undefined);

/** The posts after `asked` is saved; undefined when the one it changes is gone, or there's no room. */
export function savedNews(
	posts: readonly AdminNewsPost[],
	{ id, at, ...content }: SaveNews,
	now: number
): AdminNewsPost[] | undefined {
	const old = posts.find((post) => post.id === id);
	if (id ? !old : posts.length >= MAX_NEWS_POSTS) return undefined;
	const saved: AdminNewsPost = {
		...content,
		id:
			old?.id ??
			newsId(
				content.title,
				posts.map((post) => post.id)
			),
		at: at !== 'now' ? at : old && isLive(old, now) ? old.at : now
	};
	return old ? posts.map((post) => (post === old ? saved : post)) : [saved, ...posts];
}

export const paragraphs = (text: string): string[] =>
	text.split(/\n{2,}/).flatMap((part) => part.trim() || []);

/**
 * How many posts to mark on the menu: those since the last visit to News, or the newest alone on
 * a device that never opened it.
 */
export const unseenNews = (
	posts: readonly Pick<NewsPost, 'at'>[],
	seen: number | undefined
): number =>
	seen === undefined ? Math.min(posts.length, 1) : posts.filter(({ at }) => at > seen).length;
