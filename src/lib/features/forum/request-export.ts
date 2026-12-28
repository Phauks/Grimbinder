/**
 * Requests as Markdown, to hand off (Trevor, 2026-10-27: "make it easier for me to export
 * reports"), as Reports copies and downloads its own: the post, and what it was sent with.
 */
import type { ForumPost, ForumThread } from '#lib/core/forum/forum.ts';
import {
	reportFileName,
	reportMarkdown,
	reportsFileName,
	reportsMarkdown,
	type ExportedReport
} from '#lib/features/reports/report-export.ts';
import { fetchReportScript } from '#lib/features/reports/reports-api.ts';
import { APPLY_KIND, KIND_OF } from '#lib/core/protocol/reports/reports-protocol.ts';
import type { MessageKey } from '#lib/i18n/catalog.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { copyText } from '#lib/ui/clipboard.ts';
import { downloadFile } from '#lib/ui/download.ts';
import { fetchThread } from './forum-api.ts';
import { writerName } from './forum-text.ts';

const label = (key: MessageKey) => (t as (key: MessageKey) => string)(key);

async function exported({ post, words, sent }: ForumThread): Promise<ExportedReport> {
	const { report, ...parts } = sent ?? { report: post.n };
	const script = sent?.hasScript
		? await fetchReportScript(report).catch(() => undefined)
		: undefined;
	return {
		report: {
			id: report,
			kind: post.request?.application ? APPLY_KIND : KIND_OF[post.request?.ask ?? 'fix'],
			title: post.title,
			body: words.text,
			status: post.request?.status ?? 'new',
			createdAt: post.at,
			...parts
		},
		reporter: writerName(post.writer, post.request),
		...(script && { script })
	};
}

const failed = () => [t('errors.copyFailed'), t('errors.copyFailedDetail')] as const;

export async function copyRequest(thread: ForumThread): Promise<void> {
	await copyText(reportMarkdown(await exported(thread), label), {
		copied: [t('errors.copied'), t('reports.copiedDetail')],
		failed: failed()
	});
}

export async function downloadRequest(thread: ForumThread): Promise<void> {
	const one = await exported(thread);
	downloadFile(reportFileName(one.report.id), `${reportMarkdown(one, label)}\n`, 'text/markdown');
}

/** The requests on a page of the list, opened one by one for what they were sent with. */
async function all(posts: readonly ForumPost[]): Promise<{ text: string; count: number }> {
	const threads = await Promise.all(
		posts
			.filter((post) => post.request)
			.map((post) => fetchThread(post.n, !!post.request?.private).catch(() => undefined))
	);
	const found = await Promise.all(threads.flatMap((thread) => (thread ? exported(thread) : [])));
	return { text: reportsMarkdown(found, label, Date.now()), count: found.length };
}

export async function copyRequests(posts: readonly ForumPost[]): Promise<void> {
	const { text, count } = await all(posts);
	await copyText(text, {
		copied: [t('errors.copied'), t('reports.copiedAllDetail', { count })],
		failed: failed()
	});
}

export async function downloadRequests(posts: readonly ForumPost[]): Promise<void> {
	downloadFile(reportsFileName(Date.now()), (await all(posts)).text, 'text/markdown');
}
