/** A group's voice channels (src/lib/features/voice-channels). */
export const voiceChannels = {
	'voice-channels.yours': 'Your call',
	'voice-channels.join': 'Join',
	'voice-channels.leave': 'Leave the call',
	'voice-channels.here': { one: '{group}, {count} here', other: '{group}, {count} here' },
	'voice-channels.everyoneSees':
		"Everyone in this group's chat can see you're here. You may not know them all.",
	'voice-channels.camerasFull': '{count} cameras are on, the most this call can have.',
	'voice-channels.menu': 'More about {name}',
	'voice-channels.settings': 'Voice and video',
	'voice-channels.showFaces': 'Show the faces',
	'voice-channels.removed': "The group's owner removed you from the call",
	'voice-channels.muted': "The group's owner muted you",
	'voice-channels.unmuted': "The group's owner unmuted you",
	'voice-channels.cameraOff': "The group's owner turned off your camera",
	'voice-channels.cameraOn': "The group's owner is letting you use your camera again",
	'voice-channels.joinFailed': "Couldn't join. Check your connection.",
	'voice-channels.quietCameras': 'Cameras are off, because nobody has talked for a while.',
	'voice-channels.leftForGame': 'You left {name}.',
	'voice-channels.reportedIn': 'In the voice channel {name}, {group}',
	'voice-channels.closed.gone': "You can't join {name} any more.",
	'voice-channels.closed.full': '{name} is full.',
	'voice-channels.closed.suspended': "Your account is suspended, so it can't join calls.",
	'voice-channels.closed.budget':
		"Voice channels are off for now. This month's allowance is used up.",
	'voice-channels.closed.moved': 'You joined {name} on another device.',
	'voice-channels.closed.quiet': 'The call ended, because nobody had talked for a while.'
} as const;
