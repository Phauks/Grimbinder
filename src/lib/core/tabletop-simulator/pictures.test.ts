import { describe, expect, it } from 'vitest';
import {
	parseTablePicturePath,
	tablePicturePath,
	tablePictureType,
	uploadedPictureHash
} from './pictures.ts';

const FOLDER = 'ab'.repeat(16);
const HASH = 'cd'.repeat(32);

describe('a table picture', () => {
	it('is read back from the path it is served at', () => {
		expect(parseTablePicturePath(tablePicturePath(FOLDER, HASH))).toEqual({
			folder: FOLDER,
			hash: HASH
		});
		expect(parseTablePicturePath(`/api/table-pictures/${FOLDER}`)).toBeUndefined();
		expect(parseTablePicturePath(`/api/table-pictures/../${HASH}`)).toBeUndefined();
		expect(uploadedPictureHash(`/api/account/table-pictures/${HASH}`)).toBe(HASH);
		expect(uploadedPictureHash('/api/account/table-pictures/x')).toBeUndefined();
	});

	it('is a PNG or a JPEG by its bytes', () => {
		expect(tablePictureType(Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 1))).toBe('image/png');
		expect(tablePictureType(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
		expect(tablePictureType(new TextEncoder().encode('<svg/>'))).toBeUndefined();
	});
});
