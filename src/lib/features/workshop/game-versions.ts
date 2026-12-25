/**
 * New game's Version drop-down for a game downloaded from the Workshop (Trevor, 2026-12-18:
 * "a version dropdown", and "allow version locking, or just setting to latest"): Latest, or
 * one version the Workshop still keeps, which this device then keeps until set back.
 */
import { versionLabel } from '#lib/core/workshop/workshop-version.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { downloadItem, fetchItemPage } from './workshop-api.ts';
import { newestFor } from '#lib/core/workshop/workshop.ts';
import {
	addDownload,
	downloadedAs,
	followsBeta,
	isKept,
	setKept
} from './workshop-library.svelte.ts';

/** The drop-down's value for following the newest version. */
export const LATEST = 'latest';

export interface VersionOption {
	value: string;
	label: string;
}

/** The Workshop item, and the version held, that the game of one's own `ref` came from. */
export function downloadedGame(ref: string): { id: string; version: number } | undefined {
	return downloadedAs('game', ref);
}

/** What the device plays: Latest, or the version it keeps. */
export function chosenVersion(id: string, held: number): string {
	return isKept(id) ? String(held) : LATEST;
}

function option(version: number): VersionOption {
	return {
		value: String(version),
		label: t('modes.game.version', { version: versionLabel(version) })
	};
}

/** Before the Workshop answers, or offline: Latest and the version this device holds. */
export function heldVersions(held: number): VersionOption[] {
	return [{ value: LATEST, label: t('modes.game.latest') }, option(held)];
}

/** Latest, then every version the Workshop still keeps, newest first. */
export async function workshopVersions(id: string, held: number): Promise<VersionOption[]> {
	const page = await fetchItemPage(id).catch(() => undefined);
	const kept = new Set([
		held,
		...(page?.versions ?? []).filter((v) => v.kept).map((v) => v.version)
	]);
	return [
		{ value: LATEST, label: t('modes.game.latest') },
		...[...kept].sort((a, b) => b - a).map(option)
	];
}

/**
 * Plays `value` from now on. Latest fetches the newest version when this device's is older;
 * a version number fetches that one and keeps it. A game in progress keeps its own copy
 * (`modeOfRecord`).
 */
export async function chooseVersion(id: string, held: number, value: string): Promise<void> {
	if (value === LATEST) {
		setKept(id, false);
		const page = await fetchItemPage(id);
		const newest = page && newestFor(page, followsBeta(id));
		if (newest !== undefined && newest !== held) {
			await addDownload('game', await downloadItem(id, newest));
		}
		return;
	}
	const version = Number(value);
	if (version !== held) await addDownload('game', await downloadItem(id, version));
	setKept(id, true);
}
