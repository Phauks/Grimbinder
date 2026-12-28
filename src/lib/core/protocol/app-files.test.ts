import { expect, it } from 'vitest';
import { BRAND } from '../brand.ts';
import { appFileName, checksumLines, isAppVersion, isNewer } from './app-files.ts';

it('tells which version comes after another, by number', () => {
	expect(isNewer('1.0.10', '1.0.9')).toBe(true);
	expect(isNewer('1.1.0', '1.0.99')).toBe(true);
	expect(isNewer('1.0.9', '1.0.10')).toBe(false);
	expect(isNewer('1.0.9', '1.0.9')).toBe(false);
});

it('updates nothing for a version it can’t read', () => {
	for (const odd of ['', '1.0', '1.0.0-beta', '1.0.0.0', 'v1.0.0', '1.0.x']) {
		expect(isAppVersion(odd)).toBe(false);
		expect(isNewer(odd, '1.0.0')).toBe(false);
		expect(isNewer('9.0.0', odd)).toBe(false);
	}
});

it('writes checksums as sha256sum reads them, leaving out what isn’t known', () => {
	const [windows, mac] = [appFileName('windows', '1.0.6'), appFileName('mac')];
	expect([windows, mac]).toEqual([`${BRAND.fileSlug}-1.0.6.exe`, `${BRAND.fileSlug}.dmg`]);
	expect(checksumLines([{ saved: windows, hash: 'ab12' }, { saved: mac }])).toBe(
		`ab12  ${windows}\n`
	);
});
