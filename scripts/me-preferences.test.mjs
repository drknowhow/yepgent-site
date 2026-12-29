// /api/me must refuse a preferences save that is based on an old copy, and
// must answer every one of several first requests for a new account.
// The real me.js runs here against a small stand-in for Supabase.
import http from 'node:http';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

let row, server, me, taken, inserts;
const grant = (id, scopes = ['read']) => ({ id, name: id, event: 'E', scopes, until: Date.now() + 600000 });

before(async () => {
  server = http.createServer((req, res) => {
    let body = '';
    req.on('data', d => body += d).on('end', () => {
      const url = new URL(req.url, 'http://x');
      const send = (status, value) => { res.writeHead(status, { 'content-type': 'application/json', 'content-range': '*/0' }); res.end(JSON.stringify(value)); };
      if (url.pathname === '/auth/v1/user') return send(200, { id: 'u1', email: 'fixture@example.invalid' });
      if (url.pathname !== '/rest/v1/accounts') return send(200, []);
      if (req.method === 'POST') {
        inserts++;
        if (row || taken) return send(409, { code: '23505', details: null, hint: null, message: 'duplicate key value violates unique constraint' });
        row = { preferences: {}, ...JSON.parse(body) };
        return send(201, row);
      }
      if (!row) return send(200, []);
      const want = url.searchParams.get('preferences->>_version');
      const have = row.preferences?._version ?? null;
      const match = want === null || (want === 'is.null' ? have === null : want === 'eq.' + have);
      const single = (req.headers.accept || '').includes('vnd.pgrst.object');
      if (!match) return single
        ? send(406, { code: 'PGRST116', details: 'The result contains 0 rows', hint: null, message: 'JSON object requested, multiple (or no) rows returned' })
        : send(200, []);
      if (req.method === 'PATCH') row = { ...row, ...JSON.parse(body) };
      send(200, single ? row : [row]);
    });
  }).listen(0, '127.0.0.1');
  await new Promise(r => server.on('listening', r));
  Object.assign(process.env, { SUPABASE_URL: 'http://127.0.0.1:' + server.address().port, SUPABASE_SERVICE_KEY: 'k', SUPABASE_ANON_KEY: 'k' });
  me = (await import('../netlify/functions/me.js')).default;
});
after(() => { server.closeAllConnections(); server.close(); });
beforeEach(() => { taken = false; inserts = 0; row = { user_id: 'u1', bio: 'keep', preferences: { other: 'keep', encoreAgents: [grant('a'), grant('b')] } }; });

const call = async (method, body) => {
  const res = await me(new Request('http://x/api/me', { method, headers: { authorization: 'Bearer t' }, body: body && JSON.stringify(body) }), {});
  return { status: res.status, ...(await res.json()) };
};
const read = async () => (await call('GET')).account.preferences;
const save = preferences => call('PATCH', { preferences });
const ids = () => row.preferences.encoreAgents.map(g => g.id);

test('a stale save cannot bring back a revoked grant, also on the first versioned save', async () => {
  for (let round = 0; round < 2; round++) {
    row.preferences.encoreAgents = [grant('a'), grant('b')];
    const host = await read(), dashboard = await read();
    assert.equal((await save({ ...dashboard, encoreAgents: dashboard.encoreAgents.filter(g => g.id !== 'a') })).status, 200);
    const late = await save({ ...host, encoreAgents: [...host.encoreAgents, grant('c')] });
    assert.equal(late.status, 409);
    assert.equal(late.error, 'preferences_conflict');
    assert.deepEqual(ids(), ['b']);
  }
});

test('a stale save cannot restore removed scopes', async () => {
  const host = await read(), dashboard = await read();
  await save({ ...dashboard, encoreAgents: [grant('a', []), grant('b')] });
  assert.equal((await save(host)).status, 409);
  assert.deepEqual(row.preferences.encoreAgents[0].scopes, []);
});

test('of two saves sent together, one wins; the other succeeds after a new read', async () => {
  const p = await read();
  const both = await Promise.all([save({ ...p, encoreAgents: [grant('b')] }), save({ ...p, encoreAgents: [...p.encoreAgents, grant('c')] })]);
  assert.deepEqual(both.map(r => r.status).sort(), [200, 409]);
  const fresh = await read();
  assert.equal((await save({ ...fresh, encoreAgents: [grant('z')] })).status, 200);
  assert.deepEqual(ids(), ['z']);
  assert.equal(row.preferences.other, 'keep');
});

test('encoreAgents without the current version is refused', async () => {
  await save(await read());
  assert.equal((await save({ encoreAgents: [grant('x')] })).status, 409);
  assert.equal((await save({ _version: 5, encoreAgents: [] })).status, 400);
  assert.deepEqual(ids(), ['a', 'b']);
});

test('the server picks the version, and other saves work as before', async () => {
  const first = (await save({ ...(await read()) })).account.preferences._version;
  assert.match(first, /^[0-9a-f-]{36}$/);
  assert.equal((await call('PATCH', { bio: 'new' })).status, 200);
  assert.equal(row.preferences._version, first);
  assert.equal((await save({ theme: 'dark' })).status, 200);
  assert.notEqual(row.preferences._version, first);
  assert.equal(row.preferences.theme, 'dark');
  assert.equal((await save([1])).status, 400);
});

test('several first requests at once all get the new account', async () => {
  row = null;
  const all = await Promise.all(Array.from({ length: 5 }, () => call('GET')));
  assert.ok(inserts > 1, 'the requests must really compete');
  assert.deepEqual(all.map(r => r.status), [200, 200, 200, 200, 200]);
  assert.ok(all.every(r => r.account.user_id === 'u1'));
});

test('a duplicate that belongs to another account is still an error', async () => {
  row = null; taken = true;
  assert.equal((await call('GET')).status, 500);
});
