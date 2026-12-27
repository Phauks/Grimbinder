/** The script and the game a report or a request was sent with, for its sender and the admins. */
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { isSharedGrimoire } from '#lib/core/sync/room.ts';
import { keepGrimoire } from '#lib/features/room/board-notes.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { downloadJson } from '#lib/ui/download.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { fetchReportDraft, fetchReportGame, fetchReportScript } from './reports-api.ts';

/** What was fetched, or undefined after saying why there is nothing. */
async function fetched<T>(file: Promise<T | undefined>): Promise<T | undefined> {
	const found = await file.catch(() => undefined);
	if (found === undefined) toast(t('reports.loadFailed'), t('reports.sendFailedDetail'));
	return found;
}

/** The script, as TPI's JSON. */
export const sentScript = (id: number) => fetched(fetchReportScript(id));

export async function downloadSentGame(id: number): Promise<void> {
	const file = await fetched(fetchReportGame(id));
	if (file !== undefined) downloadJson(`report-${id}-game.json`, file);
}

/** The draft people were editing together, as it was when it was reported. */
export async function downloadSentDraft(id: number): Promise<void> {
	const file = await fetched(fetchReportDraft(id));
	if (file !== undefined) downloadJson(`report-${id}-draft.json`, file);
}

/**
 * Opens the game on this device as a copy of its own, at the point it was sent, so its History
 * steps through everything that happened before (Trevor, 2026-10-30).
 */
export async function openSentGame(id: number): Promise<void> {
	const file = await fetched(fetchReportGame(id));
	if (file === undefined) return;
	const gameId = isSharedGrimoire(file) ? await keepGrimoire(file, crypto.randomUUID()) : undefined;
	if (gameId === undefined) toast(t('reports.loadFailed'), t('reports.gameUnreadable'));
	else await goto(resolve('/game/[gameId]', { gameId }));
}
