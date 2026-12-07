import { describe, expect, it } from 'vitest';
import { inviteCodeFromLocation } from './session';

const at = (search: string, hash = '') => inviteCodeFromLocation({ search, hash });

describe('inviteCodeFromLocation', () => {
  it('reads ?room=CODE, in any case', () => {
    expect(at('?room=K7QXP')).toBe('K7QXP');
    expect(at('?room=k7qxp')).toBe('K7QXP');
    expect(at('?utm_source=chat&room=k7qxp')).toBe('K7QXP');
  });

  it('ignores codes that are the wrong length or use letters codes never contain', () => {
    expect(at('?room=K7QX')).toBeNull();
    expect(at('?room=K7QXPZ')).toBeNull();
    // I, L, O, 0 and 1 are left out of room codes, since they're easy to misread.
    expect(at('?room=K7QX0')).toBeNull();
    expect(at('?room=')).toBeNull();
    expect(at('')).toBeNull();
  });

  it('still opens the older #/join/CODE links', () => {
    expect(at('', '#/join/k7qxp')).toBe('K7QXP');
    expect(at('', '#/join/K7QX')).toBeNull();
    expect(at('', '#/preview')).toBeNull();
  });
});
