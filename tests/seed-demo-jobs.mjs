// Creates 15 finished demo jobs from last month (November 2026) in Israel's 10 largest cities.
// 5 nickname accounts post 3 jobs each, so registration stays under the 10-per-15-minutes limit.
//
//   node tests/seed-demo-jobs.mjs --base http://localhost:5097
//   node tests/seed-demo-jobs.mjs --base https://50shekel.runasp.net --live   (creates real accounts on the site)
//
// Account passwords are random and are not saved: the demo accounts are only owners of the jobs.
// Run it once per database; a second run stops at the first nickname that already exists.
import { randomBytes } from 'node:crypto';

const args = process.argv.slice(2);
const base = (args[args.indexOf('--base') + 1] ?? '').replace(/\/$/, '');
if (!args.includes('--base') || !base.startsWith('http')) { console.error('Use --base <site address>'); process.exit(2); }
const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(base);
if (!isLocal && !args.includes('--live')) { console.error(`${base} is not local. Add --live to create accounts and jobs there.`); process.exit(2); }

const regions = { jerusalem: 'ירושלים', telAviv: 'תל אביב', haifa: 'חיפה', central: 'מרכז', south: 'דרום' };
// The 10 largest cities by population, with the district stored on listings
const cities = {
  jerusalem: ['ירושלים', regions.jerusalem], telAviv: ['תל אביב - יפו', regions.telAviv], haifa: ['חיפה', regions.haifa],
  rishon: ['ראשון לציון', regions.central], petahTikva: ['פתח תקווה', regions.central], ashdod: ['אשדוד', regions.south],
  netanya: ['נתניה', regions.central], beerSheva: ['באר שבע', regions.south], holon: ['חולון', regions.telAviv], bneiBrak: ['בני ברק', regions.telAviv]
};

const accounts = [
  { nick: 'DanaFixIt', phone: '050-555-0101', role: 'Both' },
  { nick: 'MosheHelps', phone: '052-555-0102', role: 'Both' },
  { nick: 'NoaGarden', phone: '054-555-0103', role: 'Both' },
  { nick: 'YossiMoves', phone: '053-555-0104', role: 'Both' },
  { nick: 'ShiraTech', phone: '058-555-0105', role: 'Both' }
];

// [account, kind, city, category, description, price, from, to, details]
const jobs = [
  [0, 'Request', 'jerusalem', 'furniture', 'הרכבת ארון בגדים שלוש דלתות מאיקאה', 220, '2026-11-03', '2026-11-03', { itemName: 'ארון בגדים', fromTime: '09:00', toTime: '13:00', fromAddress: 'רחוב יפו 120' }],
  [0, 'Request', 'telAviv', 'computer_repair', 'מחשב נייד נכבה לבד ולא נטען', 150, '2026-11-05', '2026-11-06', { itemName: 'מחשב נייד' }],
  [0, 'Offer', 'holon', 'vehicle_help', 'החלפת גלגל ובדיקת לחץ אוויר בצמיגים', null, '2026-11-08', '2026-11-08', { fromAddress: 'רחוב סוקולוב 30' }],
  [1, 'Request', 'haifa', 'transport', 'הובלת מקרר מהדר לכרמל', 350, '2026-11-09', '2026-11-09', { itemName: 'מקרר', fromAddress: 'רחוב הנביאים 12', toAddress: 'שדרות מוריה 40', fromFloor: 2, toFloor: 4 }],
  [1, 'Request', 'rishon', 'remove_items', 'פינוי ספה ישנה ושני כיסאות', 180, '2026-11-11', '2026-11-11', { itemName: 'ספה', fromAddress: 'רחוב הרצל 45', fromFloor: 3 }],
  [1, 'Offer', 'bneiBrak', 'lessons', 'שיעורי מתמטיקה לתלמידי חטיבת ביניים', null, '2026-11-02', '2026-11-27', null],
  [2, 'Request', 'petahTikva', 'yard_work', 'גיזום עצים וניקוי חצר לפני החורף', 260, '2026-11-12', '2026-11-13', { fromTime: '08:00', toTime: '12:00' }],
  [2, 'Request', 'netanya', 'pet_care', 'האכלת חתולים בזמן חופשה של שבוע', 300, '2026-11-14', '2026-11-21', null],
  [2, 'Offer', 'ashdod', 'dog_walking', 'טיולי בוקר וערב עם כלבים בשכונה', null, '2026-11-01', '2026-11-30', null],
  [3, 'Request', 'beerSheva', 'transport', 'העברת מכונת כביסה לדירה חדשה', 240, '2026-11-16', '2026-11-16', { itemName: 'מכונת כביסה', fromAddress: 'רחוב רגר 20', toAddress: 'שדרות שז"ר 8', fromFloor: 1, toFloor: 3 }],
  [3, 'Request', 'jerusalem', 'remove_items', 'פינוי מיטה ומזרן ישנים', 160, '2026-11-18', '2026-11-18', { itemName: 'מיטה', fromAddress: 'רחוב עזה 7', fromFloor: 2 }],
  [3, 'Request', 'ashdod', 'furniture', 'פירוק והרכבת מיטת קומותיים', 200, '2026-11-20', '2026-11-20', { itemName: 'מיטת קומותיים', fromAddress: 'שדרות הרצל 15' }],
  [4, 'Request', 'telAviv', 'computer_repair', 'התקנת מדפסת ורשת אלחוטית בבית', 120, '2026-11-22', '2026-11-22', { itemName: 'מדפסת' }],
  [4, 'Offer', 'haifa', 'computer_repair', 'ניקוי וירוסים ושדרוג מחשבים ביתיים', null, '2026-11-04', '2026-11-28', null],
  [4, 'Request', 'netanya', 'vehicle_help', 'הנעת רכב עם כבלים, המצבר התרוקן', 90, '2026-11-25', '2026-11-25', { fromAddress: 'רחוב סמילנסקי 3' }]
];

async function signUp(account) {
  let cookie = '';
  const call = async (method, path, body) => {
    const r = await fetch(base + '/api' + path, { method, headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) }, body: body && JSON.stringify(body), redirect: 'manual' });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return r;
  };
  const password = 'Demo' + randomBytes(9).toString('base64url') + '7a';
  const r = await call('POST', '/auth/register', { loginName: account.nick, password, role: account.role, phoneNumber: account.phone });
  if (r.status !== 201 && r.status !== 200) throw new Error(`register ${account.nick}: ${r.status} ${(await r.text()).slice(0, 160)}`);
  return call;
}

let created = 0;
for (const [index, account] of accounts.entries()) {
  const call = await signUp(account);
  for (const [, kind, cityKey, category, description, price, fromDate, toDate, details] of jobs.filter(job => job[0] === index)) {
    const [city, region] = cities[cityKey];
    const r = await call('POST', '/listings', {
      kind, city, region, helpType: category, description, workCategory: category, status: 'Finished',
      startingPriceShekels: price, fromDate, toDate, hasCar: false, contactPhone: account.phone, workDetails: details
    });
    if (r.status !== 201) throw new Error(`job "${description}": ${r.status} ${(await r.text()).slice(0, 200)}`);
    created++;
    console.log(`created  ${account.nick.padEnd(11)} ${kind.padEnd(7)} ${city} — ${description}`);
  }
  await call('POST', '/auth/logout');
}
console.log(`\n${created} finished demo jobs created on ${base}`);
