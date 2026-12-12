import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AVATAR_COUNT } from '@least-count/protocol';
import { Avatar } from './Avatar';
import { AvatarPicker } from './AvatarPicker';
import { AVATARS } from './avatars';

describe('<Avatar>', () => {
  it('has one distinct look per avatar the server allows', () => {
    expect(AVATARS).toHaveLength(AVATAR_COUNT);
    const looks = AVATARS.map(({ name: _, ...look }) => JSON.stringify(look));
    expect(new Set(looks).size).toBe(AVATAR_COUNT);
  });

  it('wraps out-of-range indexes instead of crashing', () => {
    expect(renderToStaticMarkup(<Avatar index={-1} />)).toBe(
      renderToStaticMarkup(<Avatar index={AVATAR_COUNT - 1} />),
    );
  });

  it('labels bots with an icon, not color alone', () => {
    expect(renderToStaticMarkup(<Avatar index={0} bot />)).toContain('<title>Bot</title>');
    expect(renderToStaticMarkup(<Avatar index={0} />)).not.toContain('Bot');
  });

  it('picker: one named radio per avatar, the current one checked', () => {
    const html = renderToStaticMarkup(<AvatarPicker value={3} onChange={() => {}} />);
    expect(html.match(/type="radio"/g)).toHaveLength(AVATAR_COUNT);
    expect(html.match(/checked=""/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Avatar 4: Curls"');
  });
});
