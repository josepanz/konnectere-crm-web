import { afterAll, afterEach, beforeAll } from 'vitest';
import { resetDb, server } from './bff';

/** Levanta el BFF simulado (MSW) para un archivo de tests y lo resetea entre casos. */
export function setupBffServer(): void {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  afterEach(() => {
    server.resetHandlers();
    resetDb();
  });
  afterAll(() => server.close());
}
