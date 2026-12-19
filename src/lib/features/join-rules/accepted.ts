/**
 * The rules this phone accepted for each room it is joining, by the rules' time (core/join-rules):
 * sent with the room's hello, so a listed room with rules lets the newcomer in. Kept only while
 * the app is open: once in, the room knows the phone, and nothing is asked again.
 */
const accepted = new Map<string, number>();

export function acceptRoomRules(code: string, at: number): void {
	accepted.set(code, at);
}

export function acceptedRoomRules(code: string): number | undefined {
	return accepted.get(code);
}
