import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const script = await readFile(new URL('../client/app.js', import.meta.url), 'utf8');
const html = await readFile(new URL('../client/index.html', import.meta.url), 'utf8');
const clean = { summary: { errors: 0, warnings: 0, info: 0 }, diagnostics: [], configuration: {} };
const file = (name, arrayBuffer = async () => new TextEncoder().encode('Texto.')) => ({ name, size: 6, arrayBuffer });

// DOM e serviço locais simulados. Nenhuma requisição sai do teste.
async function client(review = () => clean) {
  const elements = new Map();
  const get = (selector) => {
    if (selector.startsWith('#')) assert.ok(html.includes(`id="${selector.slice(1)}"`), selector);
    if (!elements.has(selector)) elements.set(selector, {
      classList: { add() {}, remove() {}, toggle() {} },
      addEventListener(event, listener) { this[event] = listener; },
      replaceChildren() {}, scrollIntoView() {}
    });
    return elements.get(selector);
  };
  const warning = get('[data-filter="warning"]');
  warning.dataset = { filter: 'warning' };
  const context = {
    TextDecoder,
    window: { clearTimeout() {}, setTimeout() {} },
    document: { querySelector: get, querySelectorAll: selector => selector === '.filter-button' ? [warning] : [] },
    fetch: async (path, options) => ({ ok: true, json: async () => path === '/api/v1/capabilities'
      ? { formats: ['markdown'] } : review(JSON.parse(options.body)) })
  };
  await runInNewContext(script, context);
  return { get, warning, select: context.selectFile, review: context.reviewDocument, clear: context.clearDocument };
}

test('uma leitura atrasada não substitui o arquivo mais recente', async () => {
  let submitted;
  const ui = await client(({ document }) => { submitted = document.name; return clean; });
  const slow = Promise.withResolvers();
  const first = ui.select(file('primeiro.md', () => slow.promise));
  await ui.select(file('segundo.md'));
  slow.resolve(new TextEncoder().encode('Primeiro.'));
  await first;
  await ui.review();
  assert.equal(submitted, 'segundo.md');
  assert.equal(ui.get('#result-filename').textContent, 'segundo.md');
});

test('falha de uma leitura descartada não aparece na seleção atual', async () => {
  const ui = await client();
  const slow = Promise.withResolvers();
  const first = ui.select(file('primeiro.md', () => slow.promise));
  await ui.select(file('segundo.md'));
  slow.reject(new Error('erro de leitura'));
  await first;
  assert.equal(ui.get('#upload-error').hidden, true);
});

test('trocar ou remover o documento encerra o estado de análise da revisão anterior', async () => {
  const pending = Promise.withResolvers();
  const ui = await client(() => pending.promise);
  await ui.select(file('primeiro.md'));
  const review = ui.review();
  await ui.select(file('segundo.md'));
  assert.match(ui.get('#review-button').innerHTML, /Iniciar revisão/);
  ui.clear();
  pending.resolve(clean);
  await review;
  assert.equal(ui.get('#results-panel').hidden, true);
  assert.equal(ui.get('#review-button').disabled, true);
});

test('filtro vazio não indica documento sem achados', async () => {
  const ui = await client(() => ({ summary: { errors: 1, warnings: 0, info: 0 },
    diagnostics: [{ severity: 'error', rule: 'R038', message: 'Teste' }], configuration: {} }));
  await ui.select(file('exemplo.md'));
  await ui.review();
  assert.equal(ui.get('#results-panel').hidden, false);
  assert.equal(ui.get('#empty-filter').hidden, true);
  ui.warning.click();
  assert.equal(ui.get('#empty-results').hidden, true);
  assert.equal(ui.get('#empty-filter').hidden, false);
});

test('revisão sem diagnósticos mantém o aviso de revisão técnica', async () => {
  const ui = await client();
  await ui.select(file('exemplo.md'));
  await ui.review();
  assert.equal(ui.get('#empty-results').hidden, false);
  assert.equal(ui.get('#empty-filter').hidden, true);
});
