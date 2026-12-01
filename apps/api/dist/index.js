import { Hono } from 'hono';
import { z } from 'zod';
const app = new Hono();
const searchFilters = z.object({
    country: z.string().optional(),
    state: z.string().optional(),
    city: z.string().optional(),
    neighborhood: z.string().optional(),
    radiusKm: z.number().int().positive().optional(),
    cnae: z.string().optional(),
    segment: z.string().optional(),
    size: z.string().optional(),
    status: z.string().optional(),
    hasWebsite: z.boolean().optional(),
    minScore: z.number().int().min(0).max(100).optional(),
});
app.get('/health', (c) => c.json({ ok: true, service: 'svr-prospect-api' }));
app.get('/', (c) => c.json({
    service: 'svr-prospect-api',
    status: 'ok',
    docs: '/v1',
    health: '/health',
}));
app.post('/v1/searches', async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const parsed = searchFilters.safeParse(body);
    if (!parsed.success)
        return c.json({ code: 'VALIDATION_ERROR', message: parsed.error.message, request_id: crypto.randomUUID() }, 400);
    const jobId = crypto.randomUUID();
    return c.json({ job_id: jobId, status: 'pending' }, 202);
});
app.get('/v1/jobs/:id', (c) => {
    return c.json({ id: c.req.param('id'), status: 'pending', progress: 0 });
});
app.get('/v1/leads', (c) => {
    const cursor = c.req.query('cursor');
    const limit = Math.min(Number(c.req.query('limit') ?? 20), 100);
    return c.json({ items: [], next_cursor: null, limit, cursor });
});
app.post('/v1/campaigns/:id/start', (c) => {
    const idempotency = c.req.header('idempotency-key');
    if (!idempotency)
        return c.json({ code: 'MISSING_IDEMPOTENCY', message: 'idempotency-key required', request_id: crypto.randomUUID() }, 400);
    return c.json({ campaign_id: c.req.param('id'), status: 'queued' });
});
app.post('/v1/webhooks/:provider', async (c) => {
    return c.json({ received: true });
});
app.post('/v1/jobs/:id/cancel', (c) => {
    return c.json({ id: c.req.param('id'), status: 'canceled' });
});
export default app;
export { app };
