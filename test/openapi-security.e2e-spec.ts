import { INestApplication } from '@nestjs/common';
import { OpenAPIObject } from '@nestjs/swagger';
import { App } from 'supertest/types';
import { createOpenApiDocument } from '../src/openapi';
import { createTestApp } from './utils/create-test-app';

type Operation = {
  security?: Record<string, string[]>[];
  responses: Record<
    string,
    { content?: Record<string, { schema?: { example?: unknown } }> }
  >;
};

// Swagger UI and API-Dog only send the bearer token to operations that list
// the security scheme, so every @Roles endpoint must list it.
describe('OpenAPI security (e2e)', () => {
  let app: INestApplication<App>;
  let document: OpenAPIObject;

  beforeAll(async () => {
    app = await createTestApp();
    document = createOpenApiDocument(app);
  });

  afterAll(async () => {
    await app.close();
  });

  const operation = (path: string, method: string): Operation => {
    const item = document.paths[path] as Record<string, Operation> | undefined;
    const op = item?.[method];
    if (!op) throw new Error(`${method.toUpperCase()} ${path} not documented`);
    return op;
  };

  const usesBearer = (op: Operation): boolean =>
    (op.security ?? []).some((requirement) => 'bearer' in requirement);

  it('declares the bearer scheme', () => {
    expect(document.components?.securitySchemes?.bearer).toMatchObject({
      type: 'http',
      scheme: 'bearer',
    });
  });

  it.each([
    ['/api/v1/villages', 'post'],
    ['/api/v1/villages/{id}', 'patch'],
    ['/api/v1/sources', 'post'],
    ['/api/v1/villages/{villageId}/population-records/{id}/verify', 'post'],
    ['/api/v1/villages/{villageId}/population-conflicts', 'get'],
    ['/api/v1/villages/{villageId}/history/{id}/reject', 'post'],
    ['/api/v1/villages/{villageId}/landmarks', 'post'],
    ['/api/v1/villages/{villageId}/cultural-traits/{id}', 'delete'],
    ['/api/v1/villages/{villageId}/facilities', 'post'],
    ['/api/v1/villages/{villageId}/facilities/{id}', 'patch'],
    ['/api/v1/villages/{villageId}/facilities/{id}/verify', 'post'],
    ['/api/v1/villages/{villageId}/facilities/{id}/reject', 'post'],
    ['/api/v1/villages/{villageId}/facilities/{id}', 'delete'],
    ['/api/v1/villages/{villageId}/services', 'post'],
    ['/api/v1/villages/{villageId}/services/{id}', 'patch'],
    ['/api/v1/villages/{villageId}/services/{id}/verify', 'post'],
    ['/api/v1/villages/{villageId}/services/{id}/reject', 'post'],
    ['/api/v1/villages/{villageId}/services/{id}', 'delete'],
  ])('requires a bearer token for %s %s', (path, method) => {
    expect(usesBearer(operation(path, method))).toBe(true);
  });

  it.each([
    ['/api/v1/villages/{villageId}/population-records', 'get'],
    ['/api/v1/villages/{villageId}/population-records/{id}', 'get'],
    ['/api/v1/villages/{villageId}/history', 'get'],
    ['/api/v1/villages/{villageId}/landmarks', 'get'],
    ['/api/v1/villages/{villageId}/cultural-traits', 'get'],
    ['/api/v1/villages/{villageId}/facilities', 'get'],
    ['/api/v1/villages/{villageId}/facilities/{id}', 'get'],
    ['/api/v1/villages/{villageId}/services', 'get'],
    ['/api/v1/villages/{villageId}/services/{id}', 'get'],
  ])('allows anonymous or bearer access for %s %s', (path, method) => {
    const security = operation(path, method).security;

    expect(security).toHaveLength(2);
    expect(security).toEqual(expect.arrayContaining([{}, { bearer: [] }]));
  });

  it.each([
    ['/api/v1/villages', 'get'],
    ['/api/v1/villages/search', 'get'],
    ['/api/v1/villages/{villageId}/history/{id}', 'get'],
    ['/api/v1/villages/{villageId}/landmarks/{id}', 'get'],
    ['/api/v1/villages/{villageId}/cultural-traits/{id}', 'get'],
    ['/api/v1/auth/login', 'post'],
  ])('keeps %s %s public', (path, method) => {
    expect(usesBearer(operation(path, method))).toBe(false);
  });

  const allOperations = () =>
    Object.entries(document.paths).flatMap(([path, item]) =>
      Object.entries(item as Record<string, Operation>).map(([method, op]) => ({
        name: `${method.toUpperCase()} ${path}`,
        op,
      })),
    );

  // Endpoints that need a token but no particular role, so they never send 403.
  const TOKEN_ONLY = new Set([
    'GET /api/v1/auth/me',
    'POST /api/v1/auth/logout',
  ]);

  it('documents 401 and 403 on every endpoint that requires a token', () => {
    const missing = allOperations()
      .filter(({ op }) => {
        const security = op.security ?? [];
        const optional = security.some((s) => Object.keys(s).length === 0);
        return usesBearer(op) && !optional;
      })
      .flatMap(({ name, op }) =>
        (TOKEN_ONLY.has(name) ? ['401'] : ['401', '403'])
          .filter((status) => !op.responses[status])
          .map((status) => `${name} ${status}`),
      );

    expect(missing).toEqual([]);
  });

  it('gives every documented error an example body', () => {
    const missing = allOperations().flatMap(({ name, op }) =>
      Object.entries(op.responses)
        .filter(([status]) => !status.startsWith('2'))
        .filter(
          ([, response]) =>
            !response.content?.['application/json']?.schema?.example,
        )
        .map(([status]) => `${name} ${status}`),
    );

    expect(missing).toEqual([]);
  });
});
