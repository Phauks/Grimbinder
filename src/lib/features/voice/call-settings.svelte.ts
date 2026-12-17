/**
 * How this device takes part in a game's call, kept in this browser only: where the faces
 * show and whether its microphone and camera start on.
 */
import { readParsed, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:call-settings:v1';

/**
 * Where the faces show (Trevor, 2026-12-17: "We need options, alternative views ... build it
 * in a way that we can design others in the future"). Each is its own layout fed the same
 * faces (CameraView): on the seats of the board, or in a column beside it.
 */
export const CAMERA_VIEWS = ['seats', 'beside'] as const;
export type CameraView = (typeof CAMERA_VIEWS)[number];

export interface CallSettings {
	/** Faces on the seats unless picked otherwise (Trevor's pick, 2026-12-17: "A"). */
	view: CameraView;
	/** The microphone starts on: a table where people talk, as they would sitting round it. */
	mic: boolean;
	/** The camera starts off until this device turns it on once, then as it was last left. */
	camera: boolean;
}

const DEFAULTS: CallSettings = { view: 'seats', mic: true, camera: false };

function parse(raw: unknown): CallSettings {
	const stored = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	return {
		view: CAMERA_VIEWS.find((view) => view === stored.view) ?? DEFAULTS.view,
		mic: stored.mic !== false,
		camera: stored.camera === true
	};
}

class CallSettingsState {
	#current = $state<CallSettings>(readParsed(KEY, parse));

	get current(): CallSettings {
		return this.#current;
	}

	update(patch: Partial<CallSettings>): void {
		this.#current = { ...this.#current, ...patch };
		// Private browsing or full storage: it lasts until the page closes.
		writeStored(KEY, this.#current);
	}
}

export const callSettings = new CallSettingsState();
