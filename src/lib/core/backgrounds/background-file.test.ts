import { describe, expect, it } from 'vitest';
import { readBackgroundFile } from './background-file.ts';

describe('readBackgroundFile', () => {
	it('reads a moving scene and keeps its settings inside their limits', () => {
		const read = readBackgroundFile({
			id: 'ember',
			name: ' Ember Hearth ',
			scene: { kind: 'moving', id: 'fire', params: { embers: 99999 } }
		});
		expect(read.ok).toBe(true);
		if (!read.ok) return;
		expect(read.file.name).toBe('Ember Hearth');
		expect(read.file.scene).toMatchObject({ kind: 'moving', id: 'fire' });
		expect(read.file.scene).toMatchObject({ params: { embers: 4000 } });
	});

	it('reads a still scene', () => {
		const read = readBackgroundFile({
			id: 'green',
			name: 'Green Felt',
			scene: { kind: 'preset', id: 'felt', params: {} }
		});
		expect(read.ok && read.file.scene.kind).toBe('preset');
	});

	it('refuses a scene the app does not draw, or anything else', () => {
		expect(
			readBackgroundFile({ id: 'x', name: 'X', scene: { kind: 'moving', id: 'shader' } })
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
