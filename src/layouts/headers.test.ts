import { expect, it } from 'vitest';
import headers from '../../public/_headers?raw';
import page from './Page.astro?raw';

it('a CSP libera o texto exato da adesão à troca de página', async () => {
  const rule = /set:html="([^"]*@view-transition[^"]*)"/.exec(page)?.[1];
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rule));
  const hash = btoa(String.fromCharCode(...new Uint8Array(digest)));
  expect(headers).toContain(`style-src 'self' 'sha256-${hash}'`);
});
