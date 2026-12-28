import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { OLDEST } from './oldest.ts';

const app = (file: string) => JSON.parse(readFileSync(`programs/app/${file}`, 'utf8')).bundle;

describe('the oldest systems Downloads names', () => {
	it('are the ones the app is built for', () => {
		expect(app('tauri.macos.conf.json').macOS.minimumSystemVersion).toBe(`${OLDEST.mac}.0`);
		expect(app('tauri.conf.json').iOS.minimumSystemVersion).toBe(`${OLDEST.safari}.0`);
		expect(readFileSync('.github/workflows/app.yml', 'utf8')).toContain(`ubuntu-${OLDEST.ubuntu}`);
	});
});
