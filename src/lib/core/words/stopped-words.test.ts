import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { stoppedIn, stoppedWord } from './stopped-words.ts';

describe('words stopped before others see them', () => {
	it.each([
		['You are a faggot.', 'faggot'],
		['FAGS!', 'FAGS'],
		['n1gg3r', 'n1gg3r'],
		['n*gger', 'n*gger'],
		['niiiiggggerrr', 'niiiiggggerrr'],
		['fаggot with a Cyrillic letter', 'fаggot'],
		['fággot', 'fággot'],
		['f\u200baggot', 'f\u200baggot'],
		['so f a g g o t it is', 'f a g g o t'],
		['f.a.g.g.o.t', 'f.a.g.g.o.t'],
		['xXfaggotXx', 'faggot'],
		['retard99', 'retard'],
		['send nudes', 'nudes'],
		['free p0rn here', 'p0rn'],
		['blow-job', 'blow-job'],
		['🎲 pussy 🎲', 'pussy']
	])('stops %j', (text, word) => {
		expect(stoppedWord(text)).toBe(word);
	});

	it.each([
		// Plain swearing is allowed (Trevor, 2026-12-25).
		'What the fuck, you bastard, that was a shit vote',
		'Dick is the Imp, damn it',
		// Innocent words that hold or resemble a stopped one.
		'Scunthorpe, Essex and Penistone',
		'We met in Niger and Nigeria',
		'He sniggered at the chink in the armour',
		'A Maine coon and a raccoon in a cocoon',
		'Dick Van Dyke',
		'Kaffir lime leaves',
		'magna cum laude, document, cucumber',
		'rapping, Jaap, japes, niggardly',
		'spice, spices, spicy, despicable, conspicuous',
		'grape, drape, therapist, scrape',
		'Japan, Pakistan, analysis, titanic, assassin, cockpit, peacock, shiitake',
		'I think a b c d e f g is a scale, and F A C E too',
		'*** 1 2 3 4 ***',
		'2 + 2 = 4!',
		''
	])('lets %j through', (text) => {
		expect(stoppedWord(text)).toBeUndefined();
	});

	it('finds a word in a list or an object, but not in a picture or an id', () => {
		expect(stoppedIn({ name: 'Mine', characters: [{ ability: 'You are a retard.' }] })).toBe(
			'retard'
		);
		expect(
			stoppedIn({ image: 'data:image/png;base64,/fag/', id: 'x9-fag-81Bqz0', n: 3 })
		).toBeUndefined();
	});

	it('stops nothing in the characters, scripts and games that come with the app', () => {
		const root = join(import.meta.dirname, '..');
		const files = ['data', 'testing/games', 'party', 'word-games', 'achievements'].flatMap(
			(folder) =>
				readdirSync(join(root, folder), { recursive: true, encoding: 'utf8' })
					.filter((file) => file.endsWith('.json'))
					.map((file) => join(root, folder, file))
		);
		expect(files.length).toBeGreaterThan(100);
		const stopped = files.flatMap((file) => {
			const word = stoppedIn(JSON.parse(readFileSync(file, 'utf8')));
			return word ? [`${file}: ${word}`] : [];
		});
		expect(stopped).toEqual([]);
	});
});
