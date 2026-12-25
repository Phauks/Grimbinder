import { describe, expect, it } from 'vitest';
import {
	addLabel,
	deleteLabel,
	emptyLabels,
	childFolders,
	folderPath,
	folderTree,
	freeName,
	labelsFor,
	labelUses,
	labelsToOffer,
	libraryKey,
	folderMoveProblem,
	mergeLabels,
	moveFolder,
	parseLabels,
	renameLabel,
	setFolder,
	moveLabels,
	setName,
	toggleTag,
	type LibraryLabels
} from './library-labels.ts';

function sample(): LibraryLabels {
	let s = emptyLabels();
	s = addLabel(s, 'tags', 'Favorite', 't1');
	s = addLabel(s, 'tags', 'Wanna try', 't2');
	s = addLabel(s, 'folders', 'Club night', 'f1');
	return s;
}

describe('libraryKey', () => {
	it('gives the same key for the same script and different keys otherwise', () => {
		const a = libraryKey({ json: [{ id: '_meta', name: 'A' }, 'barkeep'] });
		const b = libraryKey({ json: [{ id: '_meta', name: 'A' }, 'barkeep'] });
		const c = libraryKey({ json: [{ id: '_meta', name: 'A' }, 'bookkeeper'] });
		expect(a).toBe(b);
		expect(a).not.toBe(c);
	});

	it('keys an official edition by its id', () => {
		expect(libraryKey({ edition: 'tb', json: [] })).toBe('edition:tb');
	});
});

describe('labels', () => {
	it('adds trimmed names and refuses blank or taken ones, ignoring case', () => {
		let s = addLabel(emptyLabels(), 'tags', '  Stupid   fun ', 'a');
		expect(s.tags).toEqual([{ id: 'a', name: 'Stupid fun' }]);
		expect(addLabel(s, 'tags', 'stupid FUN', 'b')).toBe(s);
		expect(addLabel(s, 'tags', '   ', 'c')).toBe(s);
		s = addLabel(s, 'folders', 'Stupid fun', 'f');
		expect(s.folders).toHaveLength(1);
	});

	it('names a new folder "New folder", numbered past the names taken', () => {
		let s = emptyLabels();
		expect(freeName(s.folders, 'New folder')).toBe('New folder');
		s = addLabel(s, 'folders', 'new FOLDER', 'a');
		s = addLabel(s, 'folders', 'New folder 2', 'b');
		expect(freeName(s.folders, 'New folder')).toBe('New folder 3');
	});

	it('renames, keeping the name free', () => {
		const s = sample();
		expect(renameLabel(s, 'tags', 't1', 'Favourite').tags[0].name).toBe('Favourite');
		expect(renameLabel(s, 'tags', 't1', 'wanna try')).toBe(s);
		// Its own name in another case is fine.
		expect(renameLabel(s, 'tags', 't1', 'FAVORITE').tags[0].name).toBe('FAVORITE');
	});

	it('puts a script in one folder at most and toggles tags', () => {
		let s = sample();
		s = setFolder(s, 'k', 'f1');
		s = toggleTag(s, 'k', 't1');
		s = toggleTag(s, 'k', 't2');
		expect(labelsFor(s, 'k')).toEqual({ folder: 'f1', tags: ['t1', 't2'] });
		s = toggleTag(s, 'k', 't1');
		expect(labelsFor(s, 'k').tags).toEqual(['t2']);
		s = setFolder(s, 'k', undefined);
		s = toggleTag(s, 'k', 't2');
		expect(s.scripts).toEqual({});
	});

	it('renames an item in the Library and keeps it through other changes', () => {
		let s = setName(sample(), 'k', '  Club   night  ');
		s = setFolder(s, 'k', 'f1');
		s = toggleTag(s, 'k', 't1');
		expect(labelsFor(s, 'k')).toEqual({ name: 'Club night', folder: 'f1', tags: ['t1'] });
		expect(parseLabels(JSON.parse(JSON.stringify(s)))?.scripts.k.name).toBe('Club night');
		s = setName(setFolder(toggleTag(s, 'k', 't1'), 'k', undefined), 'k', ' ');
		expect(s.scripts).toEqual({});
	});

	it('moves an item’s folder and tags to the item it became', () => {
		const s = moveLabels(toggleTag(setFolder(sample(), 'a', 'f1'), 'a', 't1'), 'a', 'b');
		expect(labelsFor(s, 'b')).toEqual({ folder: 'f1', tags: ['t1'] });
		expect(s.scripts.a).toBeUndefined();
	});

	it('ignores unknown folders and tags', () => {
		const s = sample();
		expect(setFolder(s, 'k', 'nope')).toBe(s);
		expect(toggleTag(s, 'k', 'nope')).toBe(s);
	});

	it('deleting a label takes it off its scripts, which stay', () => {
		let s = sample();
		s = toggleTag(setFolder(s, 'k', 'f1'), 'k', 't1');
		s = toggleTag(s, 'j', 't1');
		expect(labelUses(s, 'tags', 't1')).toBe(2);
		s = deleteLabel(s, 'tags', 't1');
		expect(s.tags.map((t) => t.id)).toEqual(['t2']);
		expect(s.scripts).toEqual({ k: { tags: [], folder: 'f1' } });
		s = deleteLabel(s, 'folders', 'f1');
		expect(s.scripts).toEqual({});
	});
});

describe('parseLabels', () => {
	it('round-trips stored data and starts empty on junk', () => {
		const s = toggleTag(sample(), 'k', 't1');
		expect(parseLabels(JSON.parse(JSON.stringify(s)))).toEqual(s);
		expect(parseLabels(null)).toEqual(emptyLabels());
		expect(parseLabels({ version: 1, tags: 'x', scripts: [] })).toEqual(emptyLabels());
	});

	it('drops references to labels that no longer exist', () => {
		const parsed = parseLabels({
			version: 1,
			tags: [{ id: 't1', name: 'A' }],
			folders: [],
			scripts: { k: { tags: ['t1', 'gone'], folder: 'gone' }, j: { tags: ['gone'] } }
		});
		expect(parsed?.scripts).toEqual({ k: { tags: ['t1'] } });
	});

	it('leaves data from a newer build alone', () => {
		expect(parseLabels({ version: 3 })).toBeUndefined();
	});
});

describe('nested folders', () => {
	function tree(): LibraryLabels {
		let s = emptyLabels();
		s = addLabel(s, 'folders', 'Club', 'club');
		s = addLabel(s, 'folders', 'Teensy', 'teensy', 'club');
		s = addLabel(s, 'folders', 'Done', 'done', 'teensy');
		s = setFolder(s, 'k1', 'teensy');
		s = setFolder(s, 'k2', 'done');
		return s;
	}

	it('reads version 1 folders as top-level folders', () => {
		const v1 = {
			version: 1,
			tags: [],
			folders: [{ id: 'f', name: 'Old' }],
			scripts: { k: { tags: [], folder: 'f' } }
		};
		const s = parseLabels(v1)!;
		expect(s.version).toBe(2);
		expect(s.folders).toEqual([{ id: 'f', name: 'Old' }]);
		expect(labelsFor(s, 'k').folder).toBe('f');
	});

	it('drops a parent that is missing or loops', () => {
		const s = parseLabels({
			version: 2,
			tags: [],
			folders: [
				{ id: 'a', name: 'A', parent: 'b' },
				{ id: 'b', name: 'B', parent: 'a' },
				{ id: 'c', name: 'C', parent: 'gone' }
			],
			scripts: {}
		})!;
		expect(s.folders.every((f) => f.parent === undefined)).toBe(true);
	});

	it('only needs names unique among a folder’s siblings', () => {
		let s = tree();
		s = addLabel(s, 'folders', 'teensy', 'dup', 'club');
		expect(s.folders.some((f) => f.id === 'dup')).toBe(false);
		s = addLabel(s, 'folders', 'Teensy', 'top');
		expect(s.folders.find((f) => f.id === 'top')?.parent).toBeUndefined();
	});

	it('lists children, the path and the whole tree', () => {
		const s = tree();
		expect(childFolders(s, undefined).map((f) => f.id)).toEqual(['club']);
		expect(childFolders(s, 'club').map((f) => f.id)).toEqual(['teensy']);
		expect(folderPath(s, 'done').map((f) => f.name)).toEqual(['Club', 'Teensy', 'Done']);
		expect(folderTree(s).map(({ folder, depth }) => `${depth}${folder.name}`)).toEqual([
			'0Club',
			'1Teensy',
			'2Done'
		]);
	});

	it('moves a folder, but never into itself or a folder inside it', () => {
		let s = tree();
		expect(moveFolder(s, 'club', 'done')).toBe(s);
		expect(moveFolder(s, 'club', 'club')).toBe(s);
		s = moveFolder(s, 'done', undefined);
		expect(folderPath(s, 'done').map((f) => f.name)).toEqual(['Done']);
	});

	it('says why a folder cannot move: inside itself, or a name already used there', () => {
		let s = tree();
		expect(folderMoveProblem(s, 'club', 'done')).toBe('inside');
		expect(folderMoveProblem(s, 'club', 'club')).toBe('inside');
		expect(folderMoveProblem(s, 'done', undefined)).toBeUndefined();
		s = addLabel(s, 'folders', 'Done', 'other');
		expect(folderMoveProblem(s, 'done', undefined)).toBe('nameTaken');
		// Already there: nothing to warn about.
		expect(folderMoveProblem(s, 'club', undefined)).toBeUndefined();
	});

	it('deleting a folder moves its scripts and folders up one level', () => {
		const s = deleteLabel(tree(), 'folders', 'teensy');
		expect(labelsFor(s, 'k1').folder).toBe('club');
		expect(s.folders.find((f) => f.id === 'done')?.parent).toBe('club');
		const top = deleteLabel(s, 'folders', 'club');
		expect(labelsFor(top, 'k1').folder).toBeUndefined();
		expect(top.folders.find((f) => f.id === 'done')?.parent).toBeUndefined();
	});
});

describe('mergeLabels (two devices changed the Library before syncing)', () => {
	function start(): LibraryLabels {
		let s = emptyLabels();
		s = addLabel(s, 'tags', 'Favorite', 't1');
		s = addLabel(s, 'folders', 'Club night', 'f1');
		s = addLabel(s, 'folders', 'Done', 'f2');
		s = setFolder(s, 'k1', 'f1');
		s = toggleTag(s, 'k1', 't1');
		return s;
	}

	it('keeps what each side added, and each side’s own renames and moves', () => {
		const base = start();
		let mine = addLabel(base, 'folders', 'Mine', 'f3');
		mine = renameLabel(mine, 'folders', 'f1', 'Club nights');
		let theirs = addLabel(base, 'tags', 'Theirs', 't2');
		theirs = setFolder(theirs, 'k1', 'f2');
		theirs = toggleTag(theirs, 'k2', 't2');
		const merged = mergeLabels(base, mine, theirs);
		expect(merged.folders.map((f) => f.name).sort()).toEqual(['Club nights', 'Done', 'Mine']);
		expect(merged.tags.map((t) => t.name).sort()).toEqual(['Favorite', 'Theirs']);
		expect(labelsFor(merged, 'k1')).toEqual({ tags: ['t1'], folder: 'f2' });
		expect(labelsFor(merged, 'k2').tags).toEqual(['t2']);
	});

	it('a delete wins over an untouched item, but not over one the other side changed', () => {
		const base = start();
		const mine = deleteLabel(deleteLabel(base, 'folders', 'f2'), 'tags', 't1');
		const theirs = renameLabel(base, 'tags', 't1', 'Favourite');
		const merged = mergeLabels(base, mine, theirs);
		expect(merged.folders.map((f) => f.id)).toEqual(['f1']);
		expect(merged.tags).toEqual([{ id: 't1', name: 'Favourite' }]);
	});

	it('when both changed the same thing, this device’s change wins', () => {
		const base = start();
		const mine = renameLabel(base, 'folders', 'f1', 'Mine');
		const theirs = renameLabel(base, 'folders', 'f1', 'Theirs');
		expect(mergeLabels(base, mine, theirs).folders.find((f) => f.id === 'f1')?.name).toBe('Mine');
	});

	it('mends a loop made by two moves, and numbers a name made on both devices', () => {
		const base = start();
		const mine = moveFolder(base, 'f1', 'f2');
		const theirs = addLabel(moveFolder(base, 'f2', 'f1'), 'folders', 'Club night', 'f9');
		const merged = mergeLabels(base, mine, theirs);
		// Every folder still reaches the top level.
		for (const f of merged.folders) expect(folderPath(merged, f.id).length).toBeGreaterThan(0);
		const top = merged.folders.filter((f) => !f.parent).map((f) => f.name);
		expect(new Set(top).size).toBe(top.length);
	});

	it('with no shared starting copy, keeps everything from both', () => {
		const mine = addLabel(emptyLabels(), 'folders', 'Club night', 'a');
		const theirs = addLabel(emptyLabels(), 'folders', 'Club night', 'b');
		expect(mergeLabels(undefined, mine, theirs).folders.map((f) => f.name)).toEqual([
			'Club night',
			'Club night 2'
		]);
	});
});

describe('labelsToOffer', () => {
	it('counts the folders, tags and item labels the account lacks', () => {
		const mine = setFolder(sample(), 'k1', 'f1');
		expect(labelsToOffer(mine, undefined)).toBe(4);
		expect(labelsToOffer(mine, sample())).toBe(1);
		expect(labelsToOffer(mine, mine)).toBe(0);
		expect(labelsToOffer(emptyLabels(), mine)).toBe(0);
	});
});
