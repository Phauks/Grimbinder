import { beforeEach, describe, expect, it, vi } from 'vitest';
import { roomBackgroundText } from '#lib/core/sync/room-background.ts';
import { checkPicture } from '#lib/features/pictures/picture-check-api.ts';
import { uploadRoomFile } from './room-file.ts';
import { PictureRefused, uploadRoomLayers } from './room-images.ts';

vi.mock('#lib/features/pictures/picture-check-api.ts', () => ({ checkPicture: vi.fn() }));
vi.mock('./room-file.ts', () => ({ uploadRoomFile: vi.fn(async () => true) }));

/** A PNG's first bytes, 16 pixels a side, then `rest` to tell pictures apart. */
const png = (rest: string) =>
	`data:image/png;base64,${btoa(`\x89PNG\r\n\x1a\n\0\0\0\rIHDR\0\0\0\x10\0\0\0\x10${rest}`)}`;
const file = (...pictures: string[]) =>
	new Blob(
		[
			roomBackgroundText(
				pictures.map((rest) => ({ kind: 'picture', name: rest, params: {}, picture: png(rest) }))
			)
		],
		{ type: 'application/json' }
	);

describe('a layered background going up to the room', () => {
	beforeEach(() => vi.clearAllMocks());

	it('goes up once its pictures pass the check, or when the check can’t be reached', async () => {
		vi.mocked(checkPicture).mockResolvedValueOnce('fine').mockRejectedValueOnce(new Error('off'));
		await expect(uploadRoomLayers('ABCD', 'key', file('moon', 'sun'))).resolves.toMatch(/^\w{64}$/);
		expect(uploadRoomFile).toHaveBeenCalledOnce();
	});

	it('stays here when one doesn’t pass, naming the one its owner still has to answer for', async () => {
		vi.mocked(checkPicture).mockImplementation(async (picture) =>
			(await picture.text()).includes('sun') ? 'held' : 'asked'
		);
		const layers = file('moon', 'sun');
		const refused = await uploadRoomLayers('ABCD', 'key', layers).catch((error: unknown) => error);
		expect(refused).toBeInstanceOf(PictureRefused);
		const { state, picture } = refused as PictureRefused;
		expect(state).toBe('held');
		expect(await picture?.text()).toContain('sun');
		// Not asked again straight away: an admin has to look at it first.
		await expect(uploadRoomLayers('ABCD', 'key', layers)).rejects.toBe(refused);
		expect(uploadRoomFile).not.toHaveBeenCalled();
	});
});
