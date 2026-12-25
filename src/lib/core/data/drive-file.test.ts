import { describe, expect, it } from 'vitest';
import { driveDownloadUrls, driveFileId, readScriptFile } from './drive-file.ts';

const ID = '1AVrIxWsrBMlATsoU-2M5X03jGeBaJYJb';

describe('scripts in Google Drive', () => {
	it('reads Drive file ids, through Google Docs redirect links too', () => {
		expect(driveFileId(`https://drive.google.com/file/d/${ID}/view?usp=sharing`)).toBe(ID);
		expect(driveFileId(`https://drive.google.com/open?id=${ID}`)).toBe(ID);
		const wrapped = `https://www.google.com/url?q=https://drive.google.com/file/d/${ID}/view?usp%3Dsharing&amp;sa=D&amp;source=editors`;
		expect(driveFileId(wrapped)).toBe(ID);
		expect(driveFileId('https://example.com/file/d/abc/view')).toBeUndefined();
		expect(driveFileId(wrapped.replace('www.google.com', 'notgoogle.com'))).toBeUndefined();
	});

	it('downloads from Drive’s current file host first, skipping the virus-scan page', () => {
		expect(driveDownloadUrls(ID)[0]).toBe(
			`https://drive.usercontent.google.com/download?id=${ID}&export=download&confirm=t`
		);
	});

	it('reads a downloaded script, and refuses Drive’s HTML pages', () => {
		expect(readScriptFile('\uFEFF[{"id":"_meta","name":"Contempt"},"imp"]')).toEqual([
			{ id: '_meta', name: 'Contempt' },
			'imp'
		]);
		// Hand-edited files with a trailing comma still load.
		expect(readScriptFile('["imp", "washerwoman",]\n')).toEqual(['imp', 'washerwoman']);
		expect(
			readScriptFile('<!DOCTYPE html><html><title>Google Drive - Virus scan warning')
		).toBeUndefined();
		expect(readScriptFile('{"id":"imp"}')).toBeUndefined();
	});
});
