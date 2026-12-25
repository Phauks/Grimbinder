import { PRIVACY_VERSION } from '../src/lib/core/protocol/account/account-protocol.ts';

/** What a device keeps once its guest accepted the Terms (guest-terms.svelte.ts). */
export const ACCEPTED_TERMS = {
	name: 'grim-games:terms-accepted:v1',
	value: JSON.stringify({ version: PRIVACY_VERSION, at: 0 })
};
