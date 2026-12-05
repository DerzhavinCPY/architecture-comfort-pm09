import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

let vite;
let ServicesPage;

before(async () => {
  vite = await createServer({
    root: fileURLToPath(new URL('../..', import.meta.url)),
    configFile: false,
    cacheDir: fileURLToPath(new URL('../../../temp/chat-3/vite-cache', import.meta.url)),
    appType: 'custom',
    server: { middlewareMode: true, hmr: false },
    optimizeDeps: { noDiscovery: true, include: [] },
    esbuild: { jsx: 'automatic' },
  });
  ({ default: ServicesPage } = await vite.ssrLoadModule('/src/modules/services/index.jsx'));
});

after(async () => {
  await vite?.close();
});

function render(content) {
  return renderToStaticMarkup(
    createElement(MemoryRouter, null, createElement(ServicesPage, { content })),
  );
}

test('выводит все группы, полный текст подробностей и новую услугу из content', () => {
  const content = {
    services: [
      { id: 'build', title: 'Строительство домов под ключ', intro: 'Полный цикл.', details: ['Ленточный, плитный, столбчатый фундамент.', 'Кирпич, газобетон, дерево; тепло- и звукоизоляция.'] },
      { id: 'design', title: 'Проектирование', intro: 'Проекты домов.', details: ['Индивидуальные и адаптируемые готовые проекты.', 'Озеленение, дорожки, освещение.'] },
      { id: 'finish', title: 'Отделка и ремонт', intro: 'Для новых и существующих объектов.', details: ['Сантехника, электрика и перегородки.', 'Утепление, облицовка и перепланировка.'] },
      { id: 'support', title: 'Консультации и поддержка', intro: 'На всех этапах.', details: ['Выбор материалов и составление сметы.', 'Контроль качества и соблюдение сроков.'] },
      { id: 'calculator', title: 'Калькулятор стоимости строительства', intro: 'Выберите параметры.', details: ['Площадь, этажи, фундамент, стены, крыша и дополнительные опции.'] },
      { id: 'extra', title: 'Дополнительная услуга из данных', intro: 'Расширение списка.', details: ['Этот последний подпункт должен остаться видимым целиком.'] },
    ],
    gallery: [],
  };

  const html = render(content);
  for (const service of content.services) {
    assert.ok(html.includes(service.title), `Не показана услуга: ${service.title}`);
    assert.ok(html.includes(service.intro));
    for (const detail of service.details) assert.ok(html.includes(detail), `Потерян подпункт: ${detail}`);
  }
  assert.match(html, /href="\/calculator"/);
});

test('галерея сохраняет предоставленные URL и alt, резервирует размеры и загружается лениво', () => {
  const html = render({
    services: [],
    gallery: [{ id: 'one', src: '/images/projects/house-01.webp', alt: 'Дом с кирпичными стенами' }],
  });
  const image = html.match(/<img\b[^>]*>/)?.[0];
  assert.ok(image, 'Фотография не отображается');
  assert.match(image, /src="\/images\/projects\/house-01.webp"/);
  assert.match(image, /alt="Дом с кирпичными стенами"/);
  assert.match(image, /loading="lazy"/);
  assert.match(image, /decoding="async"/);
  assert.match(image, /width="[1-9]\d*"/);
  assert.match(image, /height="[1-9]\d*"/);
});

test('пустое содержимое не заменяется выдуманными услугами и объектами', () => {
  const html = render({ services: [], gallery: [] });
  assert.match(html, /Услуги/);
  assert.doesNotMatch(html, /<article\b/);
  assert.doesNotMatch(html, /<img\b/);
  assert.match(html, /href="\/calculator"/);
});
