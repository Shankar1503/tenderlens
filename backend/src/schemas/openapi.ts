import { z } from 'zod';
import * as input from './inputs.js';

interface Route {
  method: 'get' | 'post' | 'put' | 'delete';
  path: string;
  summary: string;
  params?: z.ZodObject;
  query?: z.ZodObject;
  body?: z.ZodObject;
  signedIn?: boolean;
  success?: number;
}

/** Every route. A test checks that this list and the app agree. */
export const routes: Route[] = [
  { method: 'get', path: '/health', summary: 'Is the API connected to its database?' },
  {
    method: 'get',
    path: '/overview',
    summary: 'Totals and trends for one state',
    query: input.sourceQuery,
  },
  { method: 'get', path: '/filters', summary: 'Values to filter by', query: input.sourceQuery },
  {
    method: 'get',
    path: '/tenders',
    summary: 'Search, filter and sort tenders',
    query: input.tenderQuery,
  },
  {
    method: 'get',
    path: '/tenders/export.csv',
    summary: 'The same search as a CSV file',
    query: input.exportQuery,
  },
  {
    method: 'get',
    path: '/tenders/{source}/{id}',
    summary: 'One tender with its checks, similar tenders and reviews',
    params: input.tenderParams,
  },
  {
    method: 'put',
    path: '/tenders/{source}/{id}/reviews/{ruleId}',
    summary: 'Review one flag',
    params: input.reviewParams,
    body: input.reviewBody,
    signedIn: true,
  },
  {
    method: 'delete',
    path: '/tenders/{source}/{id}/reviews/{ruleId}',
    summary: 'Remove a review',
    params: input.reviewParams,
    signedIn: true,
    success: 204,
  },
  { method: 'get', path: '/buyers', summary: 'Buyers, largest first', query: input.buyerListQuery },
  {
    method: 'get',
    path: '/buyers/profile',
    summary: 'One buyer next to all buyers in the state',
    query: input.buyerQuery,
  },
  {
    method: 'get',
    path: '/suppliers',
    summary: 'Share of each office’s awards per supplier (Himachal Pradesh)',
    query: input.supplierQuery,
  },
  {
    method: 'post',
    path: '/predict',
    summary: 'Estimated chance of a single bid for a new Assam tender',
    body: input.predictBody,
  },
  { method: 'post', path: '/auth/login', summary: 'Sign in', body: input.loginBody },
  { method: 'post', path: '/auth/logout', summary: 'Sign out', success: 204 },
  { method: 'get', path: '/auth/me', summary: 'Who is signed in? Null for visitors' },
];

const toJson = (schema: z.ZodType) => {
  const result = z.toJSONSchema(schema, { io: 'input' });
  delete result.$schema;
  return result;
};

function parameters(schema: z.ZodObject | undefined, place: 'query' | 'path') {
  return Object.entries(schema?.shape ?? {}).map(([name, field]) => {
    const { description, ...rest } = toJson(field as z.ZodType);
    const optional = (field as z.ZodType).safeParse(undefined).success;
    return { name, in: place, required: !optional, description, schema: rest };
  });
}

const error = {
  description: 'Error',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: { code: { type: 'string' }, message: { type: 'string' } },
          },
        },
      },
    },
  },
};

/** Built from the same Zod schemas that check the input, so the two cannot disagree. */
export function openApiDocument() {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const route of routes) {
    (paths[route.path] ??= {})[route.method] = {
      summary: route.summary,
      parameters: [...parameters(route.params, 'path'), ...parameters(route.query, 'query')],
      ...(route.body && {
        requestBody: {
          required: true,
          content: { 'application/json': { schema: toJson(route.body) } },
        },
      }),
      ...(route.signedIn && { security: [{ session: [] }] }),
      responses: { [route.success ?? 200]: { description: 'Success' }, default: error },
    };
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'TenderLens API',
      version: '1.0.0',
      description: 'A flag means "worth a human look". It is not evidence of wrongdoing.',
    },
    servers: [{ url: '/api/v1' }],
    paths,
    components: {
      securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: 'session' } },
    },
  };
}
