/**
 * The one video format calls use: VP9 (Trevor, 2026-12-20: "I would rather just use the one
 * format"; not one that "discriminat[es] based upon hardware limitations"). Every current
 * browser sends and receives it in software when the device has no chip for it, where AV1 in
 * Safari needs the newest iPhones and Macs. It looks as good as VP8, the browsers' old default,
 * at roughly half the data (measured 2026-12-22 on recorded calls), and data is what a call costs.
 * The SFU never converts between formats, so a phone that can't use VP9 has voice only.
 */

/** What is read of a browser's codec (RTCRtpCodec; core needs no DOM types). */
export interface CodecCapability {
	mimeType: string;
	sdpFmtpLine?: string;
}

/** Loss repair, not a picture format: kept beside VP9, as without it a lost packet freezes a face. */
const REPAIR = new Set(['video/rtx', 'video/red', 'video/ulpfec', 'video/flexfec-03']);

/** VP9 profile 0, the only one every browser decodes; one that names no profile is profile 0. */
function isVp9(codec: CodecCapability): boolean {
	if (codec.mimeType.toLowerCase() !== 'video/vp9') return false;
	const profile = /(?:^|;)\s*profile-id=(\d+)/.exec(codec.sdpFmtpLine ?? '')?.[1];
	return profile === undefined || profile === '0';
}

/** The codecs a camera may use, from all a browser has: VP9 and repair, or none without VP9. */
export function cameraCodecs<T extends CodecCapability>(codecs: readonly T[]): T[] {
	const vp9 = codecs.filter(isVp9);
	if (!vp9.length) return [];
	return [...vp9, ...codecs.filter((codec) => REPAIR.has(codec.mimeType.toLowerCase()))];
}
