import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { RulesModal } from './RulesModal';

describe('<RulesModal>', () => {
  it('shows example cards for the rules', () => {
    const html = renderToStaticMarkup(<RulesModal open onClose={() => {}} />);
    expect(html).toContain('aria-label="5 of spades, wild (worth 0)"');
    expect(html).toContain('aria-label="Face-down card"');
    expect(html).toContain('Good Show');
    expect(html).toContain('(by default)');
  });
});
