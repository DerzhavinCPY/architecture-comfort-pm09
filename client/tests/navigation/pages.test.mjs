import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { company } from '../../../server/src/modules/content/company.data.js';
import { services } from '../../../server/src/modules/content/services.data.js';
import { reviews } from '../../../server/src/modules/content/reviews.data.js';
import { gallery, heroImage } from '../../../server/src/modules/content/gallery.data.js';

let vite;
let HomePage;
let AboutPage;
let Header;
let Footer;
const content = { company, services, reviews, gallery, heroImage };

before(async () => {
  vite = await createServer({
    root: fileURLToPath(new URL('../..', import.meta.url)),
    configFile: false,
    cacheDir: fileURLToPath(new URL('../../../temp/chat-1/vite-cache', import.meta.url)),
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
    esbuild: { jsx: 'automatic' },
  });
  ({ default: HomePage } = await vite.ssrLoadModule('/src/modules/home/index.jsx'));
  ({ default: AboutPage } = await vite.ssrLoadModule('/src/modules/about/index.jsx'));
  ({ default: Header } = await vite.ssrLoadModule('/src/shared/ui/Header.jsx'));
  ({ default: Footer } = await vite.ssrLoadModule('/src/shared/ui/Footer.jsx'));
});

after(async () => { await vite?.close(); });

function render(Component, props) {
  return renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Component, props)));
}

function text(html) {
  return html.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
}

test('home renders all three complete reviews, service overview and company contacts', () => {
  const html = render(HomePage, { content });
  const shown = text(html);
  for (const review of reviews) {
    assert.ok(shown.includes(review.text), `Отзыв ${review.author} выведен не полностью`);
    assert.ok(shown.includes(review.author));
  }
  assert.ok(shown.includes('Единственное, что хотелось бы улучшить — это скорость выполнения некоторых этапов.'));
  for (const service of services) assert.ok(shown.includes(service.title));
  for (const key of ['phone', 'email', 'address']) assert.ok(shown.includes(company[key]));
  assert.match(html, /href="\/calculator"/);
  assert.ok(html.includes(`src="${heroImage}"`));
});

test('about preserves description, history including undated entry, team, mission and every value', () => {
  const shown = text(render(AboutPage, { content }));
  for (const paragraph of company.description.split(/\n+/).filter(Boolean)) assert.ok(shown.includes(paragraph));
  for (const entry of company.history) assert.ok(shown.includes(entry.text));
  for (const value of company.values) {
    assert.ok(shown.includes(value.replace(/\s+/g, ' ')), `Не полностью выведена ценность: ${value}`);
  }
  assert.ok(shown.includes(company.team));
  assert.ok(shown.includes(company.mission));
  for (const key of ['phone', 'email', 'address']) assert.ok(shown.includes(company[key]));
  assert.ok(!shown.includes('null'));
});

test('header and footer expose the same five destinations and approved company contacts', () => {
  for (const Component of [Header, Footer]) {
    const html = render(Component, { company });
    const shown = text(html);
    for (const path of ['/', '/services', '/calculator', '/about', '/contacts']) assert.ok(html.includes(`href="${path}"`));
    assert.ok(shown.includes('Архитектура Комфорта'));
    assert.ok(shown.includes(company.phone));
  }
  const footer = text(render(Footer, { company }));
  assert.ok(footer.includes(company.email));
  assert.ok(footer.includes(company.address));
});
