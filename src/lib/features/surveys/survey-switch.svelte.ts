import { readStoredText, writeStoredText } from '#lib/ui/stored.ts';

const KEY = 'grim-games:surveys-off:v1';

/** Whether this device ever shows a survey: until it is turned off in Settings, Data. */
class SurveySwitch {
	#on = $state(readStoredText(KEY) !== 'off');

	get on(): boolean {
		return this.#on;
	}

	set(on: boolean): void {
		this.#on = on;
		writeStoredText(KEY, on ? undefined : 'off');
	}
}

export const surveySwitch = new SurveySwitch();
