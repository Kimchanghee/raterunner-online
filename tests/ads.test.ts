import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// 2026-12-13: AdSense was removed from the site entirely (loader, account meta and ad units),
// so the layout and config must not carry any AdSense wiring.
test('no AdSense loader, account meta or ad slot is wired into the layout', () => {
  const layout = readFileSync('src/layouts/Base.astro', 'utf8');
  assert.doesNotMatch(layout, /adsbygoogle|google-adsense-account|pagead2/);
  const cfg = readFileSync('src/site.config.ts', 'utf8');
  assert.doesNotMatch(cfg, /adsenseClient|adsEnabled|adSlots/);
});
