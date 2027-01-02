import { describe, expect, it } from 'vitest';
import {
	changelogReleases,
	changesAfter,
	changesBetween,
	historyOf,
	parseHistory,
	type Change
} from './changelog.ts';
import { shownSubject } from './update-notes.ts';

const change = (sha: string, date: string, release?: string, pr?: number): Change => ({
	sha,
	subject: `Change ${sha}`,
	date,
	...(pr ? { pr } : {}),
	...(release ? { release } : {})
});

describe('changelog', () => {
	it('groups changes by release, Unreleased first, then by day', () => {
		const releases = changelogReleases({
			complete: true,
			changes: [
				change('d', '2026-11-02', undefined, 12),
				change('c', '2026-11-01'),
				change('b', '2026-10-30', '0.5.0', 11),
				change('a', '2026-10-30', '0.5.0')
			]
		});
		expect(releases.map((r) => [r.version, r.date, r.count])).toEqual([
			[null, '2026-11-02', 2],
			['0.5.0', '2026-10-30', 2]
		]);
		expect(releases[0].days.map((d) => d.date)).toEqual(['2026-11-02', '2026-11-01']);
		expect(releases[0].days[0].changes).toEqual({
			commits: [{ sha: 'd', subject: 'Change d', pr: 12 }],
			complete: true
		});
		expect(releases[1].days[0].changes.commits.map((c) => c.sha)).toEqual(['b', 'a']);
	});

	it('puts changes in no tag under the candidate being tested', () => {
		const history = {
			complete: true,
			changes: [change('b', '2026-11-02'), change('a', '2026-10-30', '0.5.0')]
		};
		const versions = (running: string) => changelogReleases(history, running).map((r) => r.version);
		expect(versions('1.0.0.RC1')).toEqual(['1.0.0.RC1', '0.5.0']);
		expect(versions('1.0.0')).toEqual([null, '0.5.0']);
	});

	it('marks only the oldest day incomplete when the history stops short', () => {
		const releases = changelogReleases({
			complete: false,
			changes: [change('b', '2026-10-31'), change('a', '2026-10-30')]
		});
		expect(releases[0].days.map((d) => d.changes.complete)).toEqual([true, false]);
	});

	it('has no releases for an empty history', () => {
		expect(changelogReleases({ complete: true, changes: [] })).toEqual([]);
	});

	it('leaves out what is newer than the build running here', () => {
		const changes = ['c', 'b', 'a'].map((sha): Change => ({
			sha,
			subject: sha,
			date: '2026-12-31'
		}));
		const shas = (commit: string) =>
			historyOf({ complete: true, changes }, commit).changes.map((change) => change.sha);
		expect(shas('b')).toEqual(['b', 'a']);
		expect(shas('c')).toEqual(['c', 'b', 'a']);
		expect(shas('unknown')).toEqual(['c', 'b', 'a']);
	});

	it('is read only from a history file', () => {
		const history = { complete: true, changes: [] };
		expect(parseHistory(history)).toBe(history);
		for (const other of [undefined, null, {}, { changes: 'x', complete: true }])
			expect(parseHistory(other)).toBeNull();
	});

	it('marks what came after the build the last update replaced', () => {
		const changes = [
			change('c', '2026-11-02'),
			change('b', '2026-11-01'),
			change('a', '2026-10-30')
		];
		expect(changesAfter(changes, 'a').map((c) => c.sha)).toEqual(['c', 'b']);
		expect(changesAfter(changes, 'c')).toEqual([]);
		expect(changesAfter(changes, 'elsewhere')).toEqual([]);
		expect(changesAfter(changes, undefined)).toEqual([]);
	});

	it('lists every change between two builds, however many', () => {
		const changes = Array.from({ length: 1000 }, (_, i) => change(`c${i}`, '2026-11-02'));
		const between = changesBetween({ complete: true, changes }, 'c900', 'c2');
		expect(between?.commits.length).toBe(898);
		expect(between?.commits[0].sha).toBe('c2');
		expect(between?.commits.at(-1)?.sha).toBe('c899');
		expect(between?.complete).toBe(true);
	});

	it('marks an older or identical build as no update', () => {
		const changes = [change('b', '2026-11-02'), change('a', '2026-11-02')];
		for (const next of ['a', 'b'])
			expect(changesBetween({ complete: true, changes }, 'b', next)).toEqual({
				commits: [],
				complete: true,
				notNewer: true
			});
	});

	it("can't say what changed when it doesn't name both builds", () => {
		const history = { complete: true, changes: [change('b', '2026-11-02')] };
		expect(changesBetween(history, 'elsewhere', 'b')).toBeNull();
		expect(changesBetween(history, 'b', 'elsewhere')).toBeNull();
	});

	it('leaves plan IDs out of the titles people read', () => {
		expect(shownSubject('Flags on profiles (M170) and links (M148, M149)')).toBe(
			'Flags on profiles and links'
		);
		expect(shownSubject('Seat 7 (optional) rules')).toBe('Seat 7 (optional) rules');
	});
});
