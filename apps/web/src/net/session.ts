/**
 * Per-tab online identity, in sessionStorage: it survives a refresh (so you get your seat back)
 * but each tab is its own player, which is what you want when testing with several tabs.
 */

const TOKEN_KEY = 'lc.tabToken';
const ROOM_KEY = 'lc.room';

function storage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** A random secret for this tab. crypto.getRandomValues works on plain http too (LAN testing). */
export function tabToken(): string {
  const store = storage();
  const saved = store?.getItem(TOKEN_KEY);
  if (saved && saved.length >= 16) return saved;
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const token = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  store?.setItem(TOKEN_KEY, token);
  return token;
}

/** The room this tab is seated in, so a refresh can resume it. */
export function savedRoomCode(): string | null {
  return storage()?.getItem(ROOM_KEY) ?? null;
}

export function saveRoomCode(code: string | null) {
  const store = storage();
  if (code) store?.setItem(ROOM_KEY, code);
  else store?.removeItem(ROOM_KEY);
}

/** The link that opens this app with the join form filled in. */
export function inviteLink(code: string): string {
  return `${window.location.origin}${window.location.pathname}#/join/${code}`;
}

/** The room code in an invite link (`#/join/ABCDE`), if this is one. */
export function inviteCodeFromHash(hash: string): string | null {
  return /^#\/join\/([A-Za-z0-9]{5})$/.exec(hash)?.[1]?.toUpperCase() ?? null;
}
