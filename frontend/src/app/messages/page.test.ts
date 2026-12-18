import { escapeText } from './page';

describe('escapeText', () => {
  it('escapes HTML-sensitive characters for safe text-only rendering', () => {
    expect(escapeText('<script>alert("x")</script>')).toBe(
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;',
    );
  });

  it('escapes ampersands and single quotes', () => {
    expect(escapeText("Tom & Jerry's")).toBe('Tom &amp; Jerry&#x27;s');
  });

  it('leaves plain text unchanged', () => {
    expect(escapeText('hello world')).toBe('hello world');
  });
});
