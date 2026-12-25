import type { BackgroundFile } from './background-file.ts';

/** A small background made of layers, whole: the File guide's example (core/workshop/file-guide). */
export const EXAMPLE_BACKGROUND = {
	id: 'night-snow',
	name: 'Night snow',
	scene: {
		kind: 'layers',
		layers: [
			{ kind: 'colour', name: 'Sky', params: { top: '#1c2a44', bottom: '#0a1020' } },
			{
				kind: 'particles',
				name: 'Snow',
				params: { look: 'dot', count: 300, size: 12, towards: 180, speed: 0.08, sway: 0.4 }
			}
		]
	}
} satisfies BackgroundFile;
