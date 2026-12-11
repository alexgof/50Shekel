// API scenario tests for 50Shekel. The IDs match "Test scenarios" in PLAN.md.
//
//   node tests/smoke-test.mjs --base http://50shekel.runasp.net          read-only, safe on the live site
//   node tests/smoke-test.mjs --base http://localhost:5097 --write       also creates accounts and listings
//
// Only use --write against a local test database.

const args = process.argv.slice(2);
const base = (args[args.indexOf('--base') + 1] && args.includes('--base') ? args[args.indexOf('--base') + 1] : 'http://localhost:5097').replace(/\/$/, '');
const write = args.includes('--write');
const results = [];

class Client {
  cookies = new Map();
  async send(method, path, body) {
    const headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (this.cookies.size) headers.Cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
    for (const line of res.headers.getSetCookie?.() ?? []) {
      const [pair] = line.split(';');
      const i = pair.indexOf('=');
      const name = pair.slice(0, i).trim(), value = pair.slice(i + 1);
      if (value === '' || /expires=Thu, 01 Jan 1970/i.test(line)) this.cookies.delete(name); else this.cookies.set(name, value);
    }
    const text = await res.text();
    let json; try { json = JSON.parse(text); } catch { json = undefined; }
    return { status: res.status, headers: res.headers, text, json };
  }
  get(path) { return this.send('GET', path); }
  post(path, body = {}) { return this.send('POST', path, body); }
  put(path, body = {}) { return this.send('PUT', path, body); }
}

async function check(id, name, fn) {
  try {
    const detail = await fn();
    results.push({ id, name, ok: true, detail: detail ?? '' });
  } catch (error) {
    results.push({ id, name, ok: false, detail: error.message });
  }
}
function expect(condition, message) { if (!condition) throw new Error(message); }
const errorKeys = r => Object.keys(r.json?.errors ?? {}).map(k => k.toLowerCase());
const PRIVATE = ['phoneNumber', 'street', 'homeNumber', 'entranceCode', 'floor', 'hasElevator', 'fitsInElevator', 'workDetails'];
const hiddenPrivate = item => PRIVATE.every(f => item[f] == null);

const visitor = new Client();

// ── Read-only ──────────────────────────────────────────────────────────────
await check('R1', 'Home page loads the app', async () => {
  const r = await visitor.get('/');
  expect(r.status === 200, `status ${r.status}`);
  const js = r.text.match(/main-[A-Z0-9]+\.js/g) ?? [], css = r.text.match(/styles-[A-Z0-9]+\.css/g) ?? [];
  expect(js.length >= 1 && css.length >= 1, 'no main-*.js or styles-*.css link');
  return `${js[0]}, ${css[0]}`;
});
await check('R2', 'config.js points to /api', async () => {
  const r = await visitor.get('/config.js');
  expect(r.status === 200, `status ${r.status}`);
  expect(!/localhost/.test(r.text), `points to localhost: ${r.text.trim()}`);
  return r.text.trim();
});
await check('R3', 'Deep link returns the app', async () => {
  const r = await visitor.get('/some/page');
  expect(r.status === 200 && /<app-root>/.test(r.text), `status ${r.status}`);
});
await check('R4', 'HTTPS works', async () => {
  if (!base.startsWith('http://') || /localhost|127\.0\.0\.1/.test(base)) return 'skipped for a local address';
  const https = base.replace('http://', 'https://');
  try {
    const r = await fetch(https + '/', { redirect: 'manual' });
    expect(r.status === 200, `HTTPS status ${r.status}`);
  } catch (e) { throw new Error(`HTTPS connection failed (${e.cause?.code ?? e.message})`); }
  const plain = await fetch(base + '/', { redirect: 'manual' });
  expect([301, 302, 307, 308].includes(plain.status), `http:// does not redirect to https:// (status ${plain.status})`);
});
await check('R5', 'Security headers', async () => {
  const r = await visitor.get('/');
  const missing = ['x-content-type-options', 'referrer-policy'].filter(h => !r.headers.get(h));
  if (base.startsWith('https://') && !r.headers.get('strict-transport-security')) missing.push('strict-transport-security');
  expect(!missing.length, `missing: ${missing.join(', ')}`);
});
await check('R6', 'Membership plans', async () => {
  const r = await visitor.get('/api/plans');
  const prices = Object.fromEntries((r.json ?? []).map(p => [p.billingPeriod, p.priceShekels]));
  expect(prices.weekly === 20 && prices.monthly === 50 && prices.yearly === 300, `got ${r.text}`);
});
let firstPage;
await check('R7', 'Listings page 1 as a visitor', async () => {
  const r = await visitor.get('/api/listings?page=1');
  expect(r.status === 200 && r.json?.page === 1 && r.json?.pageSize === 20 && Array.isArray(r.json.items), `got ${r.status} ${r.text.slice(0, 120)}`);
  firstPage = r.json;
  return `${r.json.totalCount} listing(s)`;
});
await check('R8', 'Visitors cannot see private fields', async () => {
  const leaks = (firstPage?.items ?? []).filter(i => !hiddenPrivate(i)).map(i => i.id);
  expect(!leaks.length, `private data in listings ${leaks.join(', ')}`);
  return firstPage?.items.length ? `${firstPage.items.length} checked` : 'no listings to check';
});
await check('R9', 'Search and kind filter', async () => {
  for (const kind of ['Request', 'Offer']) {
    const r = await visitor.get(`/api/listings?kind=${kind}&search=a`);
    expect(r.status === 200, `${kind}: status ${r.status}`);
    expect(r.json.items.every(i => i.kind === kind), `${kind} filter returned other kinds`);
  }
});
await check('R10', '/api/auth/me as a visitor returns 401', async () => {
  const r = await visitor.get('/api/auth/me');
  expect(r.status === 401, `status ${r.status}${r.headers.get('location') ? ' → ' + r.headers.get('location') : ''}`);
});
await check('R11', 'Visitors cannot create or edit listings', async () => {
  const a = await visitor.post('/api/listings', {});
  const b = await visitor.put('/api/listings/0', {});
  expect(a.status === 401 && b.status === 401, `create ${a.status}, edit ${b.status}`);
});

// ── Creates data: local test database only ─────────────────────────────────
if (write) {
  const run = Date.now().toString(36);
  const password = () => 'Tt9' + crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  const listing = (extra = {}) => ({ kind: 'Request', city: 'חיפה', region: 'חיפה', helpType: 'other', description: 'Smoke test ' + run, startingPriceShekels: 50, hasCar: false, contactPhone: '0521234567', street: 'Herzl', homeNumber: '5', workCategory: 'other', ...extra });
  const owner = new Client(), other = new Client(), provider = new Client();
  const ownerName = 'own' + run, ownerPw = password();

  await check('W5', 'Weak password is rejected', async () => {
    const r = await new Client().post('/api/auth/register', { loginName: 'weak' + run, password: 'short', role: 'Provider' });
    expect(r.status === 400 && errorKeys(r).includes('password'), `got ${r.status} ${errorKeys(r)}`);
  });
  await check('W6', 'Non-Israeli phone is rejected', async () => {
    const r = await new Client().post('/api/auth/register', { loginName: 'ph' + run, password: password(), role: 'Customer', phoneNumber: '+1 555 1234' });
    expect(r.status === 400 && errorKeys(r).includes('phonenumber'), `got ${r.status} ${errorKeys(r)}`);
  });
  await check('W7', 'Provider can register without a phone', async () => {
    const r = await provider.post('/api/auth/register', { loginName: 'prov' + run, password: password(), role: 'Provider' });
    expect(r.status === 201, `status ${r.status} ${r.text.slice(0, 150)}`);
  });
  await check('W8', 'Customer registers and is signed in', async () => {
    const r = await owner.post('/api/auth/register', { loginName: ownerName, password: ownerPw, role: 'Both', phoneNumber: '050-123-4567' });
    expect(r.status === 201, `status ${r.status} ${r.text.slice(0, 150)}`);
    const me = await owner.get('/api/auth/me');
    expect(me.status === 200 && me.json?.loginName === ownerName && me.json?.role === 'Both', `me: ${me.status} ${me.text}`);
  });
  await check('W9', 'Duplicate login name is rejected', async () => {
    const r = await new Client().post('/api/auth/register', { loginName: ownerName, password: password(), role: 'Provider' });
    expect(r.status === 400, `status ${r.status}`);
  });
  await check('W10', 'Wrong password, then right password', async () => {
    const c = new Client();
    const bad = await c.post('/api/auth/login', { loginName: ownerName, password: ownerPw + 'x' });
    const good = await c.post('/api/auth/login', { loginName: ownerName, password: ownerPw });
    expect(bad.status === 401 && good.status === 200, `wrong ${bad.status}, right ${good.status}`);
  });
  await check('W11', 'Log out ends the session', async () => {
    const c = new Client();
    await c.post('/api/auth/login', { loginName: ownerName, password: ownerPw });
    const out = await c.post('/api/auth/logout', {});
    const me = await c.get('/api/auth/me');
    expect(out.status === 204 && me.status !== 200, `logout ${out.status}, me afterwards ${me.status}`);
  });
  await other.post('/api/auth/register', { loginName: 'oth' + run, password: password(), role: 'Customer', phoneNumber: '0541234567' });

  await check('W13', 'Price below ₪50 is rejected', async () => {
    const r = await owner.post('/api/listings', listing({ startingPriceShekels: 40 }));
    expect(r.status === 400 && errorKeys(r).includes('startingpriceshekels'), `got ${r.status} ${errorKeys(r)}`);
  });
  let requestId;
  await check('W14', 'Request at ₪50 is created and listed first', async () => {
    const r = await owner.post('/api/listings', listing());
    expect(r.status === 201, `status ${r.status} ${r.text.slice(0, 150)}`);
    requestId = r.json.id;
    const list = await visitor.get('/api/listings');
    expect(list.json.items[0]?.id === requestId, 'new listing is not first');
  });
  await check('W15', 'Unknown region is rejected', async () => {
    const r = await owner.post('/api/listings', listing({ region: 'Mars' }));
    expect(r.status === 400 && errorKeys(r).includes('region'), `got ${r.status} ${errorKeys(r)}`);
  });
  await check('W16', 'Start date after end date is rejected', async () => {
    const r = await owner.post('/api/listings', listing({ fromDate: '2027-02-02', toDate: '2027-02-01' }));
    expect(r.status === 400 && errorKeys(r).includes('datetimerange'), `got ${r.status} ${errorKeys(r)}`);
  });
  await check('W17', 'Start time after end time on the same day is rejected', async () => {
    const r = await owner.post('/api/listings', listing({ fromDate: '2027-02-02', toDate: '2027-02-02', workDetails: { fromTime: '15:00', toTime: '09:00' } }));
    expect(r.status === 400 && errorKeys(r).includes('datetimerange'), `got ${r.status} ${errorKeys(r)}`);
  });
  await check('W1', 'Member without membership cannot see private fields of a request', async () => {
    const item = (await other.get('/api/listings')).json.items.find(i => i.id === requestId);
    expect(item && hiddenPrivate(item) && !item.canEdit, `item: ${JSON.stringify(item)?.slice(0, 200)}`);
  });
  let offerId;
  await check('W2', 'Customer sees contact details of an offer', async () => {
    const r = await provider.post('/api/listings', listing({ kind: 'Offer', startingPriceShekels: null, description: 'Offer ' + run }));
    expect(r.status === 201, `create offer ${r.status} ${r.text.slice(0, 150)}`);
    offerId = r.json.id;
    const item = (await other.get('/api/listings')).json.items.find(i => i.id === offerId);
    expect(item?.phoneNumber === '0521234567' && item?.street === 'Herzl', `item: ${JSON.stringify(item)?.slice(0, 200)}`);
  });
  await check('W3', 'Owner sees own private fields and can edit', async () => {
    const item = (await owner.get('/api/listings')).json.items.find(i => i.id === requestId);
    expect(item?.canEdit && item.phoneNumber === '0521234567' && item.street === 'Herzl', `item: ${JSON.stringify(item)?.slice(0, 200)}`);
  });
  await check('W18', 'Owner edits own listing', async () => {
    const r = await owner.put(`/api/listings/${requestId}`, listing({ description: 'Edited ' + run }));
    const item = (await owner.get('/api/listings')).json.items.find(i => i.id === requestId);
    expect(r.status === 204 && item?.description === 'Edited ' + run, `edit ${r.status}, text "${item?.description}"`);
  });
  await check('W19', "Someone else's listing cannot be edited", async () => {
    const r = await other.put(`/api/listings/${requestId}`, listing({ description: 'Hijack' }));
    expect(r.status === 403, `status ${r.status}`);
  });
  await check('W20', 'Search by city', async () => {
    const hit = await visitor.get('/api/listings?search=' + encodeURIComponent('חיפה'));
    const miss = await visitor.get('/api/listings?search=Eilat' + run);
    expect(hit.json.items.some(i => i.id === requestId) && miss.json.totalCount === 0, `hit ${hit.json.totalCount}, miss ${miss.json.totalCount}`);
  });
  await check('W4', 'Paging: 20 per page', async () => {
    const before = (await visitor.get('/api/listings')).json.totalCount;
    const need = Math.max(0, 21 - before);
    for (let i = 0; i < need; i++) await owner.post('/api/listings', listing({ description: `Paging ${i} ${run}` }));
    const total = (await visitor.get('/api/listings')).json.totalCount;
    const p1 = await visitor.get('/api/listings?page=1'), p2 = await visitor.get('/api/listings?page=2');
    expect(p1.json.items.length === 20 && p2.json.items.length === total - 20, `page1 ${p1.json.items.length}, page2 ${p2.json.items.length}, total ${total}`);
  });
  await check('W12', '11th login attempt within 15 minutes is blocked', async () => {
    const c = new Client(); let last;
    for (let i = 0; i < 12; i++) last = await c.post('/api/auth/login', { loginName: 'nobody' + run, password: 'x' });
    expect(last.status === 429, `last status ${last.status}`);
  });
}

// ── Report ─────────────────────────────────────────────────────────────────
console.log(`\n50Shekel API scenarios — ${base}${write ? ' (with write scenarios)' : ' (read-only)'}\n`);
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.id.padEnd(4)} ${r.name}${r.detail ? '  — ' + r.detail : ''}`);
const failed = results.filter(r => !r.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
