/** Why a script couldn't be fetched (`fetch-script.ts`), in words for the Storyteller. */
export class ScriptFetchError extends Error {
	constructor(
		message: string,
		/** For a blocked link: the page to open so the Storyteller can copy the JSON. */
		readonly openUrl?: string
	) {
		super(message);
		this.name = 'ScriptFetchError';
	}
}
