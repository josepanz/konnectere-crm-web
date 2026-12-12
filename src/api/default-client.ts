import type { HttpClient } from '@konnectere/contracts';
import { createCrmClient, type CrmClient } from './client';

let moduleHttp: HttpClient | undefined;
let cached: CrmClient | undefined;

/** Guarda el `http` del `ModuleContext` (lo llama `init(ctx)` del manifest). */
export function setModuleHttp(http: HttpClient | undefined): void {
  moduleHttp = http;
  cached = undefined;
}

/** Cliente por defecto: usa el `http` del módulo si `init` ya corrió; si no, `/api/crm/v1`. */
export function getCrmClient(): CrmClient {
  cached ??= createCrmClient(moduleHttp ? { http: moduleHttp } : {});
  return cached;
}
