/**
 * Beta playtest (no sound on iPhone): iOS treats Web Audio like a ringtone, so the ring/silent
 * switch mutes it. Declaring the page's audio session as playback (Safari 16.4+) lets it play as
 * music does. Other browsers have no `audioSession`; nothing happens there.
 */
interface AudioSessionLike {
  type: string;
}
const isSession = (value: unknown): value is AudioSessionLike =>
  typeof value === 'object' &&
  value !== null &&
  'type' in value &&
  typeof value.type === 'string';

export function preferPlaybackSession(
  nav: object | undefined = globalThis.navigator,
): void {
  const session = nav && 'audioSession' in nav ? nav.audioSession : undefined;
  if (!isSession(session) || session.type === 'playback') return;
  try {
    session.type = 'playback';
  } catch {
    /* Refused: the audio still plays wherever the platform allows. */
  }
}
