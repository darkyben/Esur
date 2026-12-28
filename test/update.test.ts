import { expect, it } from 'vitest';
import { filesOf, versionOf } from '../src/client/version';

it('lit la version et les fichiers dans la page d’accueil publiée', () => {
  const html = '<head><meta name="version" content="1798487719000"><script type="module" crossorigin src="/assets/index-a.js"></script><link rel="stylesheet" crossorigin href="/assets/index-b.css"><link rel="icon" href="/icon-192.png"></head>';
  expect(versionOf(html)).toBe(1798487719000); expect(filesOf(html)).toEqual(['/assets/index-a.js', '/assets/index-b.css']);
  expect(versionOf('<html></html>')).toBe(0); // page d'avant ce mécanisme : jamais plus récente
});
