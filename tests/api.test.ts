import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import { createApiRouter } from '../server/routes.ts';

function startTestServer() {
  const app = express();
  app.use(express.json());
  app.use('/api', createApiRouter());
  return new Promise<{ server: ReturnType<typeof app.listen>; baseUrl: string }>((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
      }
    });
  });
}

test('Mindora AI API end-to-end verification', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    // 1. Health & Catalog
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { ok: boolean; starterPrompts: number };
    assert.equal(health.ok, true);
    assert.ok(health.starterPrompts >= 12);

    // 2. Unauthenticated dashboard request is rejected
    const unauthRes = await fetch(`${baseUrl}/api/dashboard`);
    assert.equal(unauthRes.status, 401);

    // 3. User Registration & Login
    const uniqueEmail = `test-${Date.now()}@mindora.local`;
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Engineer',
        email: uniqueEmail,
        password: 'StrongPassword123!',
      }),
    });
    assert.equal(regRes.status, 201);
    const regData = (await regRes.json()) as { token: string; user: { id: string; email: string } };
    assert.ok(regData.token);
    assert.equal(regData.user.email, uniqueEmail);

    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${regData.token}`,
    };

    // 4. Create & Fetch Custom Prompt
    const promptRes = await fetch(`${baseUrl}/api/prompts`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: 'API Contract Check',
        category: 'Web Development',
        template: 'Act as a {ROLE} and review {ENDPOINT}.',
      }),
    });
    assert.equal(promptRes.status, 201);

    // 5. Create Document & Export PDF
    const docRes = await fetch(`${baseUrl}/api/documents`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: 'Architecture Notes',
        contentType: 'Study Notes',
        content: 'Mindora AI supports structured prose and PDF export.',
      }),
    });
    assert.equal(docRes.status, 201);
    const docData = (await docRes.json()) as { document: { id: string; wordCount: number } };
    assert.equal(docData.document.wordCount, 8);

    const pdfRes = await fetch(`${baseUrl}/api/documents/${docData.document.id}/export/pdf`, {
      headers: { Authorization: `Bearer ${regData.token}` },
    });
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');
    const pdfBuf = await pdfRes.arrayBuffer();
    assert.ok(pdfBuf.byteLength > 200);

    // 6. Create Project & Dashboard Check
    const projRes = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ name: 'Release Q4', description: 'Launch docs' }),
    });
    assert.equal(projRes.status, 201);

    const dashRes = await fetch(`${baseUrl}/api/dashboard`, { headers: authHeaders });
    assert.equal(dashRes.status, 200);
    const dashData = (await dashRes.json()) as { stats: { documentsCount: number } };
    assert.ok(dashData.stats.documentsCount >= 1);

    // 7. Second user cannot access admin overview
    const user2Res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Standard Member',
        email: `member-${Date.now()}@mindora.local`,
        password: 'StrongPassword123!',
      }),
    });
    const user2 = (await user2Res.json()) as { token: string };
    const forbiddenAdmin = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${user2.token}` },
    });
    assert.equal(forbiddenAdmin.status, 403);
  } finally {
    server.close();
  }
});
