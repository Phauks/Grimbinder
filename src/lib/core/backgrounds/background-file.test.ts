import { describe, expect, it } from 'vitest';
import { readBackgroundFile } from './background-file.ts';

describe('readBackgroundFile', () => {
	it('reads its layers and keeps their settings inside their limits', () => {
		const read = readBackgroundFile({
			id: 'ember',
			name: ' Ember Hearth ',
			scene: { kind: 'layers', layers: [{ kind: 'lightning', params: { perMinute: 99 } }] }
		});
		expect(read.ok).toBe(true);
		if (!read.ok) return;
		expect(read.file.name).toBe('Ember Hearth');
		expect(read.file.scene.layers).toMatchObject([
			{ kind: 'lightning', params: { perMinute: 12 } }
		]);
	});

	it('refuses a scene the app does not draw, or anything else', () => {
		expect(
			readBackgroundFile({ id: 'x', name: 'X', scene: { kind: 'moving', id: 'fire' } })
		).toMatchObject({ ok: false, where: 'scene' });
		expect(
			readBackgroundFile({ id: 'x', name: 'X', scene: { kind: 'code', source: 'run()' } })
		).toMatchObject({ ok: false, where: 'scene' });
		expect(readBackgroundFile({ id: 'x', name: '', scene: {} })).toMatchObject({
			ok: false,
			where: 'name'
		});
		expect(readBackgroundFile([])).toMatchObject({ ok: false });
	});
});
