// node --test _backend/test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readSchedule } from './schedule.mjs';
import { buildIcs, buildMime, buildSchedule, createService, memoryStore, slotKey } from './src/core.mjs';

const config = readSchedule(new URL('../ces-config.js', import.meta.url).pathname);

function setup(at = '2027-01-05T20:00:00Z', limits) {
    const schedule = buildSchedule(config);
    const store = memoryStore();
    const mails = [];
    const clock = { now: new Date(at) };
    const service = createService({
        schedule,
        store,
        mailer: { send: async (m) => { mails.push(m); } },
        settings: { from: { name: 'Iruri Labs', address: 'meetings@example.com' }, notify: ['team@example.com'], siteUrl: 'https://example.com/ces/', ipSalt: 't', limits },
        now: () => clock.now,
    });
    const post = (path, body, ip = '10.0.0.1') => service.http({ method: 'POST', path, query: {}, body: JSON.stringify(body), ip });
    const get = (path, query = {}) => service.http({ method: 'GET', path, query, ip: '10.0.0.1' });
    return { schedule, store, mails, clock, service, post, get };
}

const first = '2027-01-06T18:00:00.000Z'; // Wed, Jan 6, 10:00 AM in Las Vegas
const visitor = { start: first, name: 'Ada Park', email: 'ada@example.org', company: 'Northwind', note: 'Booth 12', place: 'ours', visitorTimeZone: 'Asia/Seoul' };
const textOf = (mail) => Buffer.from(/Content-Type: text\/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n([A-Za-z0-9+/=\r\n]+?)\r\n--/.exec(mail.raw)[1], 'base64').toString('utf8');
const refOf = (mail) => /\?cancel=([0-9TZ]+\.[0-9a-f]{32})/.exec(textOf(mail))[1];

test('the schedule matches the settings file', () => {
    const { schedule } = setup();
    const perDay = {};
    for (const key of schedule.slots.keys()) {
        const day = new Intl.DateTimeFormat('en-CA', { timeZone: config.timeZone }).format(new Date(key));
        perDay[day] = (perDay[day] || 0) + 1;
    }
    assert.deepEqual(perDay, { '2027-01-06': 32, '2027-01-07': 26, '2027-01-08': 36, '2027-01-09': 28 });
    assert.ok(schedule.slots.has(first));
    assert.ok(!schedule.slots.has('2027-01-07T22:00:00.000Z'), 'a blocked range is never offered');
    assert.equal(slotKey(schedule, '2027-01-06 10:00'), first);
});

test('a booking takes the slot and emails both sides', async () => {
    const t = setup();
    const res = await t.post('/book', visitor);
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.mailed, true);
    assert.match(res.body.uid, /^ces-[0-9a-f]{12}@example\.com$/);
    assert.equal(res.body.token, undefined, 'the cancel token only travels by email');

    assert.deepEqual((await t.get('/slots')).body.taken, [first]);
    assert.equal(t.mails.length, 2);
    assert.deepEqual(t.mails[0].to, ['ada@example.org']);
    assert.deepEqual(t.mails[1].to, ['team@example.com']);
    assert.match(t.mails[0].raw, /^Subject: Confirmed: Iruri Labs at CES 2027, Wed, Jan 6, 10:00 AM PT\r$/m);
    assert.match(t.mails[0].raw, /text\/calendar; charset=UTF-8; method=REQUEST/);
    assert.match(t.mails[1].raw, /^Reply-To: "Ada Park" <ada@example\.org>\r$/m);
});

test('the same time cannot be booked twice', async () => {
    const t = setup();
    assert.equal((await t.post('/book', visitor)).status, 200);
    const again = await t.post('/book', { ...visitor, email: 'someone@else.org' });
    assert.equal(again.status, 409);
    assert.equal(again.body.error, 'taken');
    assert.equal(t.mails.length, 2);
});

test('two requests for one time at once: one wins', async () => {
    const t = setup();
    const both = await Promise.all([t.post('/book', visitor), t.post('/book', { ...visitor, email: 'b@else.org' })]);
    assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
    assert.equal(t.store.rows.size, 1);
});

test('bad input is turned away', async () => {
    const t = setup();
    assert.equal((await t.post('/book', { ...visitor, name: ' ' })).body.field, 'name');
    assert.equal((await t.post('/book', { ...visitor, email: 'ada@nowhere' })).body.field, 'email');
    assert.equal((await t.post('/book', { ...visitor, email: 'a@b.org\r\nBcc: x@y.org' })).body.field, 'email');
    assert.equal((await t.post('/book', { ...visitor, start: '2027-01-06T18:05:00.000Z' })).body.error, 'slot');
    assert.equal((await t.post('/book', { ...visitor, start: '2027-01-07T22:00:00.000Z' })).body.error, 'slot');
    assert.equal((await t.service.http({ method: 'POST', path: '/book', body: 'x'.repeat(5000), ip: '1' })).status, 400);
    assert.equal((await t.service.http({ method: 'POST', path: '/book', body: '{', ip: '1' })).status, 400);
    assert.equal((await t.service.http({ method: 'DELETE', path: '/book', ip: '1' })).status, 404);
    assert.equal(t.store.rows.size, 0);
});

test('a time that has started is not bookable', async () => {
    const t = setup('2027-01-06T18:00:00Z');
    const res = await t.post('/book', visitor);
    assert.equal(res.status, 409);
    assert.equal(res.body.error, 'past');
});

test('header text from the visitor cannot add mail headers', async () => {
    const t = setup();
    await t.post('/book', { ...visitor, name: 'Ada\r\nBcc: victim@example.org', company: '김대유 연구소' });
    for (const mail of t.mails) {
        const head = mail.raw.split('\r\n\r\n')[0];
        assert.ok(!/^Bcc:/m.test(head));
        assert.ok(/^[\x20-\x7e\r\n]*$/.test(head), 'headers are plain ASCII');
    }
});

test('one email address holds at most three upcoming meetings', async () => {
    const t = setup();
    const keys = [...t.schedule.slots.keys()];
    for (let i = 0; i < 3; i++) assert.equal((await t.post('/book', { ...visitor, start: keys[i] })).status, 200);
    const fourth = await t.post('/book', { ...visitor, start: keys[3], email: 'ADA@example.org' });
    assert.equal(fourth.status, 409);
    assert.equal(fourth.body.error, 'limit');
});

test('one network address is slowed down', async () => {
    const t = setup(undefined, { perIpPerHour: 2 });
    const keys = [...t.schedule.slots.keys()];
    assert.equal((await t.post('/book', { ...visitor, start: keys[0], email: 'a@x.org' })).status, 200);
    assert.equal((await t.post('/book', { ...visitor, start: keys[1], email: 'b@x.org' })).status, 200);
    assert.equal((await t.post('/book', { ...visitor, start: keys[2], email: 'c@x.org' })).status, 429);
    assert.equal((await t.post('/book', { ...visitor, start: keys[2], email: 'c@x.org' }, '10.0.0.2')).status, 200);
});

test('the visitor cancels with the link from the email', async () => {
    const t = setup();
    await t.post('/book', visitor);
    const ref = refOf(t.mails[0]);

    assert.equal((await t.get('/booking', { ref: ref.replace(/.$/, ref.endsWith('0') ? '1' : '0') })).status, 404);
    assert.equal((await t.post('/cancel', { ref: 'nonsense' })).status, 404);

    const seen = await t.get('/booking', { ref });
    assert.equal(seen.status, 200);
    assert.equal(seen.body.start, first);
    assert.equal(seen.body.name, undefined, 'the link does not hand out personal details');

    assert.equal((await t.post('/cancel', { ref })).status, 200);
    assert.deepEqual((await t.get('/slots')).body.taken, []);
    assert.equal(t.mails.length, 4);
    assert.match(t.mails[2].raw, /^Subject: Cancelled: Iruri Labs at CES 2027/m);
    assert.match(t.mails[2].raw, /method=CANCEL/);
    assert.equal((await t.post('/cancel', { ref })).status, 404, 'a link works once');
    assert.equal((await t.post('/book', { ...visitor, email: 'next@example.org' })).status, 200, 'the time is open again');
});

test('a meeting that has started cannot be cancelled by link', async () => {
    const t = setup();
    await t.post('/book', visitor);
    const ref = refOf(t.mails[0]);
    t.clock.now = new Date('2027-01-06T18:01:00Z');
    assert.equal((await t.post('/cancel', { ref })).body.error, 'past');
});

test('a failed email does not undo the booking', async () => {
    const schedule = buildSchedule(config);
    const store = memoryStore();
    const service = createService({
        schedule,
        store,
        mailer: { send: async () => { throw new Error('rejected'); } },
        settings: { from: { name: 'Iruri Labs', address: 'meetings@example.com' }, notify: ['team@example.com'], siteUrl: 'https://example.com/ces/', ipSalt: 't' },
        now: () => new Date('2027-01-05T20:00:00Z'),
    });
    const res = await service.http({ method: 'POST', path: '/book', body: JSON.stringify(visitor), ip: '1' });
    assert.equal(res.status, 200);
    assert.equal(res.body.mailed, false);
    assert.equal(store.rows.size, 1);
});

test('team commands: list, block, unblock, cancel', async () => {
    const t = setup();
    await t.post('/book', visitor);

    const blocked = await t.service.admin({ admin: 'block', from: '2027-01-06 10:00', to: '2027-01-06 11:00', note: 'keynote' });
    assert.equal(blocked.blocked.length, 3);
    assert.equal(blocked.alreadyTaken.length, 1);
    assert.equal((await t.post('/book', { ...visitor, start: '2027-01-06T18:15:00.000Z', email: 'x@y.org' })).body.error, 'taken');

    const list = await t.service.admin({ admin: 'list' });
    assert.equal(list.items.length, 4);
    assert.equal(list.items[0].email, 'ada@example.org');
    assert.equal(list.open, 122 - 4);

    const opened = await t.service.admin({ admin: 'unblock', from: '2027-01-06 10:00', to: '2027-01-06 11:00' });
    assert.equal(opened.opened.length, 3);
    assert.equal(t.store.rows.size, 1, 'unblocking leaves bookings alone');

    const cancelled = await t.service.admin({ admin: 'cancel', from: '2027-01-06 10:00' });
    assert.equal(cancelled.ok, true);
    assert.equal(cancelled.visitorTold, true);
    assert.match(t.mails.at(-2).raw.split('\r\n\r\n')[0], /^Subject: Cancelled:/m);
    assert.equal((await t.service.admin({ admin: 'cancel', from: '2027-01-06 10:00' })).error, 'notfound');
});

test('the confirmation carries its picture inside the message', async () => {
    const schedule = buildSchedule(config);
    const mails = [];
    const service = createService({
        schedule,
        store: memoryStore(),
        mailer: { send: async (m) => { mails.push(m); } },
        settings: { from: { name: 'Iruri Labs', address: 'meetings@example.com' }, notify: ['team@example.com'], siteUrl: 'https://example.com/ces/', ipSalt: 't', banner: { type: 'image/jpeg', filename: 'b.jpg', data: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) } },
        now: () => new Date('2027-01-05T20:00:00Z'),
    });
    await service.http({ method: 'POST', path: '/book', body: JSON.stringify(visitor), ip: '1' });
    const [toVisitor, toTeam] = mails.map((m) => m.raw);
    assert.match(toVisitor, /Content-Type: multipart\/related; type="text\/html"; boundary="rel_/);
    assert.match(toVisitor, /Content-Type: image\/jpeg; name="b\.jpg"\r\nContent-Transfer-Encoding: base64\r\nContent-ID: <banner@example\.com>\r\nContent-Disposition: inline; filename="b\.jpg"\r\n\r\n\/9j\/2Q==/);
    const html = Buffer.from(/Content-Type: text\/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n([A-Za-z0-9+/=\r\n]+?)\r\n--/.exec(toVisitor)[1], 'base64').toString('utf8');
    assert.match(html, /<img src="cid:banner@example\.com"/);
    assert.match(html, /Your meeting is booked/);
    assert.ok(!html.includes('<script'), 'no script in mail');
    assert.ok(!/multipart\/related/.test(toTeam), 'the team copy has no picture');
});

test('calendar files: CRLF lines of at most 75 octets, escaped text', () => {
    const ics = buildIcs({
        method: 'REQUEST',
        uid: 'ces-abc@example.com',
        sequence: 0,
        stamp: new Date('2027-01-01T00:00:00Z'),
        start: new Date(first),
        end: new Date('2027-01-06T18:15:00.000Z'),
        summary: 'Iruri Labs at CES 2027',
        location: 'Venetian Expo, Booth 50759, Las Vegas',
        description: 'A long line; with, punctuation\nand a second line that keeps going well past the seventy-five octet limit 김대유 김대유 김대유',
        organizer: { name: 'Daeyu "D" Kim', address: 'meetings@example.com' },
        attendee: { name: 'Ada: Park', address: 'ada@example.org' },
    });
    assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
    assert.ok(!/[^\r]\n/.test(ics), 'every line ends in CRLF');
    for (const line of ics.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line);
    const unfolded = ics.replace(/\r\n /g, '');
    assert.match(unfolded, /LOCATION:Venetian Expo\\, Booth 50759\\, Las Vegas/);
    assert.match(unfolded, /DESCRIPTION:A long line\\; with\\, punctuation\\nand a second/);
    assert.match(unfolded, /ORGANIZER;CN="Daeyu D Kim":mailto:meetings@example\.com/);
    assert.match(unfolded, /DTSTART:20270106T180000Z/);
});

test('mail: parts decode back to what went in', () => {
    const raw = buildMime({
        from: { name: 'Iruri Labs', address: 'meetings@example.com' },
        to: [{ name: '박하나', address: 'hana@example.org' }],
        subject: 'Confirmed: 이루리 at CES 2027 – Wed',
        text: 'Hello 박하나\nline two',
        html: '<p>Hello</p>',
        calendar: { method: 'REQUEST', body: 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n', inline: true, filename: 'invite.ics' },
        date: new Date('2027-01-01T00:00:00Z'),
    });
    const [head] = raw.split('\r\n\r\n');
    assert.match(head, /^Date: Fri, 01 Jan 2027 00:00:00 \+0000\r$/m);
    assert.match(head, /^To: =\?UTF-8\?B\?[A-Za-z0-9+/=]+\?= <hana@example\.org>\r$/m);
    assert.match(head, /^Content-Type: multipart\/mixed; boundary="mix_[0-9a-f]+"$/m);
    const text = /Content-Type: text\/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n([A-Za-z0-9+/=\r\n]+?)\r\n--/.exec(raw)[1];
    assert.equal(Buffer.from(text, 'base64').toString('utf8'), 'Hello 박하나\nline two');
    for (const line of raw.split('\r\n')) assert.ok(line.length <= 78, line);
});
