import { ProblemError } from '@konnectere/contracts';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { createCrmClient } from '../api/client';
import { isConflict, sortParam } from '../api/hooks';
import { crmText } from '../i18n/i18n';
import { crmMessages } from '../i18n/messages';
import { db, server } from '../test/bff';
import { setupBffServer } from '../test/setup-msw';
import {
  dayBounds,
  formatDate,
  formatDateTime,
  formatMoney,
  fromLocalInput,
  parseDateOnly,
  toDateOnly,
  toLocalInput,
} from './format';

setupBffServer();

describe('formato', () => {
  it('formatMoney usa Intl según locale y moneda', () => {
    expect(formatMoney('1234.5', 'USD', 'en-US')).toBe('$1,234.50');
    expect(formatMoney(1234.5, 'EUR', 'de-DE').replace(/\s/g, ' ')).toBe('1.234,50 €');
    expect(formatMoney('10', 'PYG', 'es-PY')).toContain('10');
    expect(formatMoney('1', 'XX', 'en')).toBe('1.00 XX');
  });

  it('fechas', () => {
    expect(formatDate(null)).toBe('');
    expect(formatDate('nope')).toBe('');
    expect(formatDate('2026-12-01T12:00:00.000Z', 'en-US')).toContain('2026');
    expect(formatDateTime('2026-12-01T12:00:00.000Z', 'en-US')).toContain('2026');
    expect(formatDateTime(undefined)).toBe('');
    expect(parseDateOnly('2027-01-31')?.getDate()).toBe(31);
    expect(parseDateOnly('')).toBeUndefined();
    expect(toDateOnly(new Date(2027, 0, 5))).toBe('2027-01-05');
    expect(toDateOnly(undefined)).toBeNull();
    const { start, end } = dayBounds(new Date(2026, 11, 12, 15, 30));
    expect(new Date(end).getTime() - new Date(start).getTime()).toBe(86_400_000 - 1);
    expect(fromLocalInput('')).toBeNull();
    expect(fromLocalInput('x')).toBeNull();
    expect(toLocalInput(fromLocalInput('2026-12-12T10:30'))).toBe('2026-12-12T10:30');
    expect(toLocalInput(null)).toBe('');
  });
});

describe('hooks utilitarios e i18n', () => {
  it('sortParam sólo acepta columnas ordenables', () => {
    expect(sortParam([{ id: 'name', desc: true }], ['name'])).toBe('-name');
    expect(sortParam([{ id: 'name', desc: false }], ['name'])).toBe('name');
    expect(sortParam([{ id: 'x', desc: false }], ['name'])).toBeUndefined();
    expect(sortParam([], ['name'])).toBeUndefined();
  });

  it('isConflict reconoce 409 problem+json', () => {
    expect(isConflict(new ProblemError({ title: 'c', status: 409 }))).toBe(true);
    expect(isConflict(new ProblemError({ title: 'c', status: 500 }))).toBe(false);
    expect(isConflict(new Error('x'))).toBe(false);
  });

  it('catálogos es/en con las mismas claves y placeholders', () => {
    const { es, en } = crmMessages.messages;
    expect(Object.keys(en ?? {}).sort()).toEqual(Object.keys(es ?? {}).sort());
    const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
    for (const [key, text] of Object.entries(es ?? {})) {
      expect(placeholders(en?.[key] ?? ''), key).toEqual(placeholders(text));
    }
  });

  it('crmText resuelve fuera de React con fallback a es', () => {
    expect(crmText('en-US', 'nav.deals')).toBe('Deals');
    expect(crmText('fr', 'nav.deals')).toBe('Oportunidades');
    expect(crmText('es', 'no.existe')).toBe('no.existe');
  });
});

describe('cliente HTTP del BFF', () => {
  it('arma rutas, query y cuerpo con version / If-Match', async () => {
    const seen: { method: string; url: string; headers: Headers; body: unknown }[] = [];
    server.use(
      http.all('/api/crm/v1/*', async ({ request }) => {
        seen.push({
          method: request.method,
          url: request.url,
          headers: request.headers,
          body:
            request.method === 'GET' || request.method === 'DELETE'
              ? null
              : await request.json().catch(() => null),
        });
        return request.method === 'DELETE'
          ? new HttpResponse(null, { status: 204 })
          : HttpResponse.json({ items: [], nextCursor: null });
      }),
    );
    const client = createCrmClient();
    await client.deals.list({ q: 'a b', sort: '-amount', limit: 10, cursor: undefined, empty: '' });
    await client.companies.update('c1', 3, { name: 'X' });
    await client.contacts.remove('k1', 4);
    await client.deals.moveStage('d1', 2, 's2');
    await client.dashboard('p1');
    await client.pipelines.reorder('p1', ['a', 'b']);
    await client.tags.create('vip', `#${'f'.repeat(6)}`);
    expect(seen[0]?.url).toContain('/deals?q=a+b&sort=-amount&limit=10');
    expect(seen[1]?.body).toEqual({ name: 'X', version: 3 });
    expect(seen[2]?.headers.get('if-match')).toBe('"4"');
    expect(seen[3]).toMatchObject({ method: 'PATCH', body: { stageId: 's2', version: 2 } });
    expect(seen[4]?.url).toContain('/dashboard?pipelineId=p1');
    expect(seen[5]).toMatchObject({ method: 'PUT', body: { stageIds: ['a', 'b'] } });
    expect(seen[6]?.body).toEqual({ name: 'vip', color: `#${'f'.repeat(6)}` });
    expect(client.contacts.exportUrl({ q: 'x y', ownerId: undefined })).toBe(
      '/api/crm/v1/contacts/export?q=x+y',
    );
    expect(client.contacts.exportUrl()).toBe('/api/crm/v1/contacts/export');
  });

  it('importCsv envía text/csv con el token CSRF y traduce los errores a ProblemError', async () => {
    document.cookie = 'knx_csrf=tok%3D1';
    const spy = vi.spyOn(globalThis, 'fetch');
    const client = createCrmClient();
    const file = new Blob(['name,email\nA,a@example.test'], { type: 'text/csv' });
    const report = await client.contacts.importCsv(file);
    expect(report.failed).toBe(0);
    const init = spy.mock.calls.at(-1)?.[1] as RequestInit;
    expect((init.headers as Record<string, string>)['X-CSRF-Token']).toBe('tok=1');
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('text/csv');

    db.importResponse = new Response('no-json', { status: 502 });
    await expect(client.contacts.importCsv(file)).rejects.toBeInstanceOf(ProblemError);
    db.importResponse = Response.json({ title: 'Too big', status: 413 }, { status: 413 });
    await expect(client.contacts.importCsv(file)).rejects.toMatchObject({ status: 413 });
    document.cookie = 'knx_csrf=; Max-Age=0';
    spy.mockRestore();
  });

  it('importCsv lee el CSRF __Host- con el prefijo de COOKIE_PREFIX', async () => {
    const runtime = window as Window & { __KNX_ENV__?: Record<string, unknown> };
    runtime.__KNX_ENV__ = { COOKIE_PREFIX: 'acme' };
    // jsdom no acepta cookies `__Host-` (exigen Secure): se simula lo que vería el navegador.
    const cookies = vi
      .spyOn(document, 'cookie', 'get')
      .mockReturnValue('knx_csrf=otro; acme_csrf=plano; __Host-acme_csrf=tok-host');
    const spy = vi.spyOn(globalThis, 'fetch');
    try {
      await createCrmClient().contacts.importCsv(new Blob(['name\nA'], { type: 'text/csv' }));
      const init = spy.mock.calls.at(-1)?.[1] as RequestInit;
      expect((init.headers as Record<string, string>)['X-CSRF-Token']).toBe('tok-host');
    } finally {
      delete runtime.__KNX_ENV__;
      cookies.mockRestore();
      spy.mockRestore();
    }
  });
});
