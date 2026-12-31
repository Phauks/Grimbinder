/**
 * What this device remembers for surveys (core/surveys/due.ts), and the moments one can follow:
 * a line where each happens. It all stays on the device, and nothing is noted while surveys are
 * turned off.
 */
import { opened, readSurveyRecord, withMoment, type SurveyRecord } from '#lib/core/surveys/due.ts';
import type { SurveyDid } from '#lib/core/surveys/survey.ts';
import { previousBuild } from '#lib/features/about/seen-builds.ts';
import { buildInfo } from '#lib/build-info.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';
import { surveySwitch } from './survey-switch.svelte.ts';

const KEY = 'grim-games:surveys:v1';
/** A room closed this soon after a game had one. */
const SAME_EVENING_MS = 12 * 60 * 60 * 1000;

function blank(now: number): SurveyRecord {
	return {
		seed: Math.random(),
		// An earlier build ran here, so what comes first from now on may not be a first.
		old: previousBuild(buildInfo.commit) !== undefined,
		opened: now,
		moments: {},
		mine: {}
	};
}

export const readRecord = (): SurveyRecord =>
	readParsed(KEY, readSurveyRecord) ?? blank(Date.now());

export function changeRecord(change: (record: SurveyRecord) => SurveyRecord): SurveyRecord {
	const next = change(readRecord());
	writeStored(KEY, next);
	return next;
}

function note(change: (record: SurveyRecord) => SurveyRecord): void {
	if (surveySwitch.on) changeRecord(change);
}

/** The app opened, before anything else is noted. */
export const noteOpened = (): void => note((record) => opened(record, Date.now()));

export const noteMoment = (did: SurveyDid): void =>
	note((record) => withMoment(record, did, Date.now()));

/**
 * Settings, Data. Off forgets what was noted; what this device answered stays, so a gift still
 * comes and no survey shows twice. The time off doesn't count as being away.
 */
export function turnSurveys(on: boolean): void {
	surveySwitch.set(on);
	changeRecord((record) => ({ ...record, opened: Date.now(), moments: {} }));
}

/** A room closed before a game: not one where people just played. */
export function noteRoomClosed(): void {
	const { moments } = readRecord();
	const played = Math.max(moments.finished?.at ?? 0, moments.hosted?.at ?? 0);
	if (Date.now() - played > SAME_EVENING_MS) noteMoment('never-started');
}

/** An account made since the last one noted here. */
export function noteAccount(createdAt: number): void {
	const now = Date.now();
	const known = readRecord().moments['signed-up']?.at ?? 0;
	const fresh = now - createdAt < SAME_EVENING_MS;
	if (fresh && createdAt > known) noteMoment('signed-up');
}
