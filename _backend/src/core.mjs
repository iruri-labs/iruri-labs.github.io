/*
 * CES meeting booking: the rules, the emails and the calendar files.
 *
 * Nothing here talks to AWS. The store and the mailer are passed in, so the same
 * code runs in Lambda (index.mjs), in the local dev server and in the tests.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const CRLF = '\r\n';

/* ---------- Schedule ---------- */

// Mirrors the slot list ces.js builds in the browser from the same settings.
export function buildSchedule(cfg) {
    const stepMs = cfg.durationMinutes * 60000;
    if (!(stepMs > 0)) throw new Error('schedule: durationMinutes');
    const at = (date, hm) => {
        const d = new Date(`${date}T${hm}:00${cfg.utcOffset}`);
        if (Number.isNaN(d.getTime())) throw new Error(`schedule: bad time ${date} ${hm}`);
        return d.getTime();
    };
    const slots = new Map();
    let lastEnd = 0;
    for (const day of cfg.days) {
        const open = at(day.date, day.open);
        const close = at(day.date, day.close);
        const blocked = (day.blocked || []).map(([a, b]) => [at(day.date, a), at(day.date, b)]);
        for (let t = open; t + stepMs <= close; t += stepMs) {
            if (blocked.some(([a, b]) => t < b && t + stepMs > a)) continue;
            slots.set(new Date(t).toISOString(), { start: new Date(t), end: new Date(t + stepMs) });
        }
        lastEnd = Math.max(lastEnd, close);
    }
    if (!slots.size) throw new Error('schedule: no slots');
    return { ...cfg, slots, lastEnd: new Date(lastEnd) };
}

// "2027-01-07 10:15" on the show-floor clock, or a full ISO time, to the slot's ISO key.
export function slotKey(schedule, text) {
    const t = String(text || '').trim();
    const local = /^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})$/.exec(t);
    const d = local
        ? new Date(`${local[1]}T${local[2].padStart(2, '0')}:${local[3]}:00${schedule.utcOffset}`)
        : new Date(t);
    return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

/* ---------- Text ---------- */

const plain = (s) => s.replace(/[\u00a0\u202f]/g, ' ');

function formats(schedule) {
    const make = (options, zone) => new Intl.DateTimeFormat('en-US', { ...options, timeZone: zone });
    const day = make({ weekday: 'short', month: 'short', day: 'numeric' }, schedule.timeZone);
    const time = make({ hour: 'numeric', minute: '2-digit' }, schedule.timeZone);
    const month = make({ month: 'short' }, schedule.timeZone);
    const dayOfMonth = make({ day: 'numeric' }, schedule.timeZone);
    const weekday = make({ weekday: 'long' }, schedule.timeZone);
    return {
        tile: (a) => ({ month: month.format(a), day: dayOfMonth.format(a), weekday: weekday.format(a) }),
        range: (a, b) => plain(`${time.format(a)} – ${time.format(b)}`),
        // Same wording as the booking page: "Wed, Jan 6, 10:00 AM – 10:15 AM PT"
        when: (a, b) => plain(`${day.format(a)}, ${time.format(a)} – ${time.format(b)} ${schedule.timeZoneLabel}`),
        short: (a) => plain(`${day.format(a)}, ${time.format(a)} ${schedule.timeZoneLabel}`),
        local: (a, zone) => {
            if (!zone || zone === schedule.timeZone) return '';
            try {
                const d = make({ weekday: 'short', month: 'short', day: 'numeric' }, zone);
                const t = make({ hour: 'numeric', minute: '2-digit' }, zone);
                const text = plain(`${d.format(a)}, ${t.format(a)}`);
                return text === plain(`${day.format(a)}, ${time.format(a)}`) ? '' : `${text} (${zone.replace(/_/g, ' ')})`;
            } catch {
                return '';
            }
        },
    };
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/* ---------- Calendar files (RFC 5545) ---------- */

const icsText = (v) => String(v).replace(/\\/g, '\\\\').replace(/[,;]/g, (c) => '\\' + c).replace(/\r?\n/g, '\\n');
const icsParam = (v) => '"' + String(v).replace(/["\r\n]/g, ' ').replace(/\s+/g, ' ').trim() + '"';
const icsStamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

// Lines are at most 75 octets; a longer one continues on the next line after a space.
function icsFold(line) {
    const out = [];
    let cur = '';
    let bytes = 0;
    for (const ch of line) {
        const n = Buffer.byteLength(ch);
        if (bytes + n > (out.length ? 74 : 75)) {
            out.push(cur);
            cur = '';
            bytes = 0;
        }
        cur += ch;
        bytes += n;
    }
    out.push(cur);
    return out.join(CRLF + ' ');
}

export function buildIcs({ method, uid, sequence, stamp, start, end, summary, location, description, organizer, attendee, cancelled }) {
    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Iruri Labs//Meeting booking//EN',
        'CALSCALE:GREGORIAN',
        `METHOD:${method}`,
        'BEGIN:VEVENT',
        `UID:${uid}`,
        `SEQUENCE:${sequence}`,
        `DTSTAMP:${icsStamp(stamp)}`,
        `DTSTART:${icsStamp(start)}`,
        `DTEND:${icsStamp(end)}`,
        `SUMMARY:${icsText(summary)}`,
        `LOCATION:${icsText(location)}`,
        `DESCRIPTION:${icsText(description)}`,
    ];
    if (organizer) lines.push(`ORGANIZER;CN=${icsParam(organizer.name)}:mailto:${organizer.address}`);
    if (attendee) {
        lines.push(`ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE;CN=${icsParam(attendee.name)}:mailto:${attendee.address}`);
    }
    lines.push(`STATUS:${cancelled ? 'CANCELLED' : 'CONFIRMED'}`, 'TRANSP:OPAQUE');
    if (!cancelled) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Reminder', 'TRIGGER:-PT15M', 'END:VALARM');
    lines.push('END:VEVENT', 'END:VCALENDAR');
    return lines.map(icsFold).join(CRLF) + CRLF;
}

/* ---------- Email (RFC 5322 / MIME) ---------- */

const base64Lines = (body) => (Buffer.isBuffer(body) ? body : Buffer.from(body, 'utf8')).toString('base64').replace(/.{76}(?=.)/g, '$&' + CRLF);

// Header text that is not plain ASCII goes out as RFC 2047 encoded words.
function headerText(text) {
    if (/^[\x20-\x7e]*$/.test(text)) return text;
    const words = [];
    let cur = '';
    for (const ch of text) {
        if (Buffer.byteLength(cur + ch) > 42) {
            words.push(cur);
            cur = '';
        }
        cur += ch;
    }
    if (cur) words.push(cur);
    return words.map((w) => `=?UTF-8?B?${Buffer.from(w, 'utf8').toString('base64')}?=`).join(CRLF + ' ');
}

function mailbox(m) {
    if (typeof m === 'string') return m;
    if (!m.name) return m.address;
    const name = /^[\x20-\x7e]*$/.test(m.name) ? '"' + m.name.replace(/["\\]/g, '\\$&') + '"' : headerText(m.name);
    return `${name} <${m.address}>`;
}

// calendar: { method, body, inline } — `inline` adds the text/calendar part that mail
// apps turn into an invitation with Yes / No buttons; the .ics file is always attached.
// images: [{ cid, type, filename, data }] — pictures the HTML shows as <img src="cid:…">.
// They travel inside the message, so they appear without a "show images" click.
export function buildMime({ from, to, replyTo, subject, text, html, calendar, images = [], date }) {
    const mark = randomBytes(9).toString('hex');
    const part = (type, body, extra = []) => [`Content-Type: ${type}`, 'Content-Transfer-Encoding: base64', ...extra, '', base64Lines(body)].join(CRLF);
    const multipart = (boundary, parts) => parts.map((p) => `--${boundary}${CRLF}${p}${CRLF}`).join('') + `--${boundary}--`;

    let htmlPart = part('text/html; charset=UTF-8', html);
    if (images.length) {
        const relBoundary = `rel_${mark}`;
        const pictures = images.map((i) => part(`${i.type}; name="${i.filename}"`, i.data, [`Content-ID: <${i.cid}>`, `Content-Disposition: inline; filename="${i.filename}"`]));
        htmlPart = `Content-Type: multipart/related; type="text/html"; boundary="${relBoundary}"${CRLF}${CRLF}${multipart(relBoundary, [htmlPart, ...pictures])}`;
    }
    const alternatives = [part('text/plain; charset=UTF-8', text), htmlPart];
    if (calendar && calendar.inline) alternatives.push(part(`text/calendar; charset=UTF-8; method=${calendar.method}`, calendar.body));
    const altBoundary = `alt_${mark}`;
    const altBody = multipart(altBoundary, alternatives);

    const head = [
        `From: ${mailbox(from)}`,
        `To: ${to.map(mailbox).join(', ')}`,
        replyTo ? `Reply-To: ${mailbox(replyTo)}` : '',
        `Subject: ${headerText(subject)}`,
        `Date: ${date.toUTCString().replace('GMT', '+0000')}`,
        'MIME-Version: 1.0',
    ].filter(Boolean);

    if (!calendar) {
        return [...head, `Content-Type: multipart/alternative; boundary="${altBoundary}"`, '', altBody, ''].join(CRLF);
    }
    const mixBoundary = `mix_${mark}`;
    const file = part(`application/ics; name="${calendar.filename}"`, calendar.body, [
        `Content-Disposition: attachment; filename="${calendar.filename}"`,
    ]);
    const body = multipart(mixBoundary, [`Content-Type: multipart/alternative; boundary="${altBoundary}"${CRLF}${CRLF}${altBody}`, file]);
    return [...head, `Content-Type: multipart/mixed; boundary="${mixBoundary}"`, '', body, ''].join(CRLF);
}

/* ---------- Input ---------- */

const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

const EMAIL = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

const sameToken = (a, b) => {
    const x = Buffer.from(String(a));
    const y = Buffer.from(String(b));
    return x.length === y.length && timingSafeEqual(x, y);
};

const compact = (iso) => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, ''); // 20270106T180000Z
const expand = (c) => {
    const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(String(c || ''));
    return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}.000Z` : '';
};

/* ---------- Service ---------- */

/*
 * store:  list() -> items, get(start) -> item | null, create(item) -> boolean,
 *         remove(start, { kind, token }) -> item | null, bump(key, ttl) -> count
 * mailer: send({ to: [address], raw: string }) -> Promise
 * settings: { from: { name, address }, notify: [address], siteUrl, ipSalt, limits?,
 *             banner?: { type, filename, data } — the picture on the confirmation email }
 */
export function createService({ schedule, store, mailer, settings, now = () => new Date(), log = () => {} }) {
    const fmt = formats(schedule);
    const limits = { perIpPerHour: 30, perEmail: 3, bodyBytes: 4096, ...settings.limits };
    const host = schedule.host;
    const hostLine = `${host.name} (${host.title}, ${host.company})`;
    const boothPlace = `${schedule.venue}, Booth ${schedule.booth}`;
    const domain = settings.from.address.split('@')[1];
    // Rows are removed by the table's own expiry 60 days after the show.
    const expires = Math.floor(schedule.lastEnd.getTime() / 1000) + 60 * 86400;

    const reply = (status, body) => ({ status, body });
    const fail = (status, error, extra) => reply(status, { ok: false, error, ...extra });

    const cancelUrl = (b) => `${settings.siteUrl}?cancel=${compact(b.start)}.${b.token}#book`;
    const uidOf = (b) => `ces-${b.id}@${domain}`;

    const send = async (label, message) => {
        try {
            await mailer.send({ to: message.to.map((m) => (typeof m === 'string' ? m : m.address)), raw: buildMime({ ...message, from: settings.from, date: now() }) });
            return true;
        } catch (err) {
            log({ at: 'mail-failed', label, error: String(err && err.name ? err.name : err) });
            return false;
        }
    };

    const lines = (rows) => rows.map(([k, v]) => `${(k + ':').padEnd(12)}${v}`).join('\n');

    /* ----- How the emails look -----
     * Tables and inline styles only: mail apps drop most other CSS. One frame for every
     * message, in the site's own ink-on-paper palette. */
    const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
    const SERIF = "'EB Garamond',Georgia,'Times New Roman',serif";
    const INK = '#0b0b0c';
    const SOFT = '#5c5c61';
    const LINE = '#e4e4e1';
    const type = (size, line, weight, color = INK, family = SANS) => `font-family:${family};font-size:${size}px;line-height:${line}px;font-weight:${weight};color:${color};`;
    const link = (href, label, color = INK) => `<a href="${esc(href)}" style="color:${color};text-decoration:underline;">${esc(label)}</a>`;
    // The padding sits on the cell, not the link: Outlook ignores padding on links.
    const button = (href, label) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${INK}" style="border-radius:999px;background:${INK};padding:12px 24px;"><a href="${esc(href)}" style="${type(15, 20, 500, '#ffffff')}text-decoration:none;display:inline-block;white-space:nowrap;">${esc(label)}</a></td></tr></table>`;
    const siteLabel = settings.siteUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');

    // rows: [label, html]. primary / secondary: [href, label]. when: { start, range, sub: [text], cancelled }
    const frame = ({ preheader, context, banner, title, lead, when, rows = [], primary, secondary, note, footer }) => {
        const tile = fmt.tile(when.start);
        const gone = when.cancelled ? 'text-decoration:line-through;' : '';
        const details = rows.map(([k, v], i) => `<tr><td width="104" valign="top" style="width:104px;padding:12px 0;${i ? `border-top:1px solid ${LINE};` : ''}${type(14, 22, 400, SOFT)}">${esc(k)}</td><td valign="top" style="padding:12px 0;${i ? `border-top:1px solid ${LINE};` : ''}${type(15, 22, 400)}">${v}</td></tr>`).join('');
        return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(title)}</title>
</head>
<body style="margin:0;padding:0;background:#f1f1ef;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f1f1ef;"><tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid ${LINE};border-radius:16px;overflow:hidden;">
<tr><td bgcolor="${INK}" style="background:${INK};padding:20px 32px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="${type(17, 24, 600, '#fafafa')}">${esc(host.company)}</td>
<td align="right" style="${type(14, 24, 400, '#a8a8ad')}">${esc(context)}</td>
</tr></table>
</td></tr>
${banner ? `<tr><td bgcolor="${INK}" style="background:${INK};font-size:0;line-height:0;"><img src="cid:${banner.cid}" width="600" alt="${esc(banner.alt)}" style="display:block;width:100%;max-width:600px;height:auto;border:0;${type(14, 20, 400, '#a8a8ad')}"></td></tr>` : ''}
<tr><td style="padding:32px 32px 0;">
<h1 style="margin:0;${type(30, 36, 400, INK, SERIF)}letter-spacing:-0.01em;">${esc(title)}</h1>
<p style="margin:8px 0 0;${type(16, 24, 400, SOFT)}">${lead}</p>
</td></tr>
<tr><td style="padding:24px 32px 0;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td width="72" align="center" valign="middle" style="width:72px;border:1px solid ${LINE};border-radius:12px;padding:10px 0;">
<div style="${type(13, 16, 500, SOFT)}">${esc(tile.month)}</div>
<div style="${type(34, 38, 400, INK, SERIF)}${gone}">${esc(tile.day)}</div>
</td>
<td valign="middle" style="padding-left:16px;">
<div style="${type(20, 28, 600)}${gone}white-space:nowrap;">${esc(when.range)}</div>
${[`${tile.weekday}, ${schedule.city} time (${schedule.timeZoneLabel})`, ...when.sub].map((t) => `<div style="${type(14, 20, 400, SOFT)}">${esc(t)}</div>`).join('')}
</td>
</tr></table>
</td></tr>
${details ? `<tr><td style="padding:24px 32px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${LINE};border-bottom:1px solid ${LINE};">${details}</table></td></tr>` : ''}
${primary ? `<tr><td style="padding:28px 32px 0;">${button(primary[0], primary[1])}</td></tr>` : ''}
${secondary ? `<tr><td style="padding:${primary ? 16 : 28}px 32px 0;${type(15, 20, 400)}">${link(secondary[0], secondary[1])}</td></tr>` : ''}
<tr><td style="padding:20px 32px 32px;${type(14, 22, 400, SOFT)}">${note}</td></tr>
<tr><td bgcolor="#fafafa" style="background:#fafafa;border-top:1px solid ${LINE};padding:20px 32px;${type(12, 18, 400, '#77777c')}">${esc(host.company)} · ${link(settings.siteUrl, siteLabel, '#77777c')}<br>${esc(footer)}</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
    };

    // What the two sides read for one booking.
    const describe = (b) => {
        const start = new Date(b.start);
        const end = new Date(b.end);
        const who = b.name + (b.company ? ` (${b.company})` : '');
        const ours = b.place !== 'yours';
        return {
            start,
            end,
            who,
            when: fmt.when(start, end),
            short: fmt.short(start),
            range: fmt.range(start, end),
            local: fmt.local(start, b.tz),
            placeVisitor: ours ? boothPlace : 'Your booth',
            placeHost: ours ? boothPlace : `Their booth${b.company ? ` (${b.company})` : ''}`,
        };
    };

    const visitorIcs = (b, d, cancelled) => buildIcs({
        method: cancelled ? 'CANCEL' : 'REQUEST',
        uid: uidOf(b),
        sequence: cancelled ? 1 : 0,
        stamp: now(),
        start: d.start,
        end: d.end,
        summary: `${host.company} at ${schedule.eventName}`,
        location: `${d.placeVisitor}, ${schedule.city}`,
        description: `Meeting with ${hostLine}.` + (cancelled ? '' : `\nTo cancel or pick another time: ${cancelUrl(b)}`),
        organizer: { name: host.name, address: settings.from.address },
        attendee: { name: b.name, address: b.email },
        cancelled,
    });

    const hostIcs = (b, d, cancelled) => buildIcs({
        method: cancelled ? 'CANCEL' : 'PUBLISH',
        uid: `host-${uidOf(b)}`,
        sequence: cancelled ? 1 : 0,
        stamp: now(),
        start: d.start,
        end: d.end,
        summary: `${schedule.eventName}: ${d.who}`,
        location: `${d.placeHost}, ${schedule.city}`,
        description: [`With ${d.who}`, `Email: ${b.email}`, b.note ? `Note: ${b.note}` : '', cancelled ? '' : `Cancel: ${cancelUrl(b)}`].filter(Boolean).join('\n'),
        cancelled,
    });

    const mailto = (b, d) => `mailto:${b.email}?subject=${encodeURIComponent(`Our meeting at ${schedule.eventName}, ${d.short}`)}`;

    const mailBooked = (b) => {
        const d = describe(b);
        const picture = settings.banner ? { cid: `banner@${domain}`, alt: `${host.company} at ${schedule.eventName}` } : null;
        const visitor = send('booked-visitor', {
            to: [{ name: b.name, address: b.email }],
            subject: `Confirmed: ${host.company} at ${schedule.eventName}, ${d.short}`,
            text: [
                `Hello ${b.name},`,
                '',
                `Your meeting with ${hostLine} at ${schedule.eventName} is booked.`,
                '',
                lines([['When', d.when + (d.local ? ` / ${d.local}` : '')], ['Where', `${d.placeVisitor}, ${schedule.city}`], ['Length', `${schedule.durationMinutes} minutes`]]),
                '',
                'A calendar invitation is attached.',
                '',
                'To cancel or pick another time:',
                cancelUrl(b),
                '',
                'You can also reply to this email.',
                '',
                host.company,
                settings.siteUrl,
            ].join('\n'),
            html: frame({
                preheader: `${d.when} at ${d.placeVisitor}. A calendar invitation is attached.`,
                context: `${schedule.eventName}, ${schedule.city}`,
                banner: picture,
                title: 'Your meeting is booked',
                lead: `Hello ${esc(b.name)}, we look forward to meeting you at ${esc(schedule.eventName)}.`,
                when: { start: d.start, range: d.range, sub: d.local ? [`Your time: ${d.local}`] : [] },
                rows: [
                    ['Where', esc(`${d.placeVisitor}, ${schedule.city}`)],
                    ['With', esc(`${host.name}, ${host.title}, ${host.company}`)],
                    ['Length', esc(`${schedule.durationMinutes} minutes`)],
                ],
                primary: [`${settings.siteUrl}#products`, "See what we're showing"],
                secondary: [cancelUrl(b), 'Cancel or pick another time'],
                note: 'A calendar invitation is attached. If anything changes on your side, reply to this email.',
                footer: `You are getting this because a meeting was booked with this address on ${siteLabel}.`,
            }),
            images: picture ? [{ cid: picture.cid, ...settings.banner }] : [],
            calendar: { method: 'REQUEST', body: visitorIcs(b, d, false), inline: true, filename: 'invite.ics' },
        });

        const rows = [['When', d.when], ['Who', d.who], ['Email', b.email], ['Where', d.placeHost]];
        if (b.note) rows.push(['Note', b.note]);
        if (d.local) rows.push(['Their time', d.local]);
        const team = send('booked-host', {
            to: settings.notify,
            replyTo: { name: b.name, address: b.email },
            subject: `${schedule.eventName} meeting booked: ${d.short}, ${d.who}`,
            text: [lines(rows), '', 'Replying to this email writes to the visitor.', '', 'Cancel it (the visitor is told):', cancelUrl(b)].join('\n'),
            html: frame({
                preheader: `${d.who}, ${d.when}, ${d.placeHost}`,
                context: `${schedule.eventName} bookings`,
                title: 'New meeting booked',
                lead: `${esc(d.who)} booked a time on the ${esc(schedule.eventName)} page.`,
                when: { start: d.start, range: d.range, sub: [] },
                rows: [
                    ['Who', esc(d.who)],
                    ['Email', link(`mailto:${b.email}`, b.email)],
                    ['Where', esc(d.placeHost)],
                    ...(b.note ? [['Note', esc(b.note)]] : []),
                    ...(d.local ? [['Their time', esc(d.local)]] : []),
                ],
                primary: [mailto(b, d), `Write to ${b.name.split(' ')[0]}`],
                secondary: [cancelUrl(b), 'Cancel this meeting'],
                note: 'Replying to this email also writes to the visitor. Cancelling tells them by email. The attached file adds the meeting to your calendar.',
                footer: 'Sent by the booking service behind the CES page.',
            }),
            calendar: { method: 'PUBLISH', body: hostIcs(b, d, false), inline: false, filename: 'meeting.ics' },
        });
        return Promise.all([visitor, team]);
    };

    const mailCancelled = (b, byHost) => {
        const d = describe(b);
        const again = settings.siteUrl + '#book';
        const visitor = send('cancelled-visitor', {
            to: [{ name: b.name, address: b.email }],
            subject: `Cancelled: ${host.company} at ${schedule.eventName}, ${d.short}`,
            text: [
                `Hello ${b.name},`,
                '',
                byHost
                    ? `We had to cancel your meeting with ${hostLine} on ${d.when}. We are sorry for the change.`
                    : `Your meeting with ${hostLine} on ${d.when} is cancelled.`,
                '',
                'Pick another time:',
                again,
                '',
                host.company,
            ].join('\n'),
            html: frame({
                preheader: `${d.when} is cancelled. You can pick another time.`,
                context: `${schedule.eventName}, ${schedule.city}`,
                title: 'Your meeting is cancelled',
                lead: byHost
                    ? `Hello ${esc(b.name)}, we had to cancel this meeting. We are sorry for the change.`
                    : `Hello ${esc(b.name)}, this time is open again. Nothing else is needed from you.`,
                when: { start: d.start, range: d.range, sub: [], cancelled: true },
                rows: [['Where', esc(`${d.placeVisitor}, ${schedule.city}`)], ['With', esc(`${host.name}, ${host.title}, ${host.company}`)]],
                primary: [again, 'Pick another time'],
                note: 'The attached file removes the meeting from your calendar. Questions? Reply to this email.',
                footer: `You are getting this because a meeting was booked with this address on ${siteLabel}.`,
            }),
            calendar: { method: 'CANCEL', body: visitorIcs(b, d, true), inline: true, filename: 'cancelled.ics' },
        });
        const rows = [['Was', d.when], ['Who', d.who], ['Email', b.email]];
        const said = byHost ? 'Cancelled from our side. The visitor was told.' : 'The visitor cancelled. The time is open again.';
        const team = send('cancelled-host', {
            to: settings.notify,
            replyTo: { name: b.name, address: b.email },
            subject: `${schedule.eventName} meeting cancelled: ${d.short}, ${d.who}`,
            text: [said, '', lines(rows)].join('\n'),
            html: frame({
                preheader: `${d.who}, ${d.when}`,
                context: `${schedule.eventName} bookings`,
                title: 'Meeting cancelled',
                lead: esc(said),
                when: { start: d.start, range: d.range, sub: [], cancelled: true },
                rows: [['Who', esc(d.who)], ['Email', link(`mailto:${b.email}`, b.email)]],
                primary: [mailto(b, d), `Write to ${b.name.split(' ')[0]}`],
                note: 'The attached file removes the meeting from your calendar.',
                footer: 'Sent by the booking service behind the CES page.',
            }),
            calendar: { method: 'CANCEL', body: hostIcs(b, d, true), inline: false, filename: 'cancelled.ics' },
        });
        return Promise.all([visitor, team]);
    };

    /* ----- Public: GET /slots ----- */
    const slots = async () => {
        const t = now().getTime();
        const taken = (await store.list()).map((i) => i.start).filter((s) => new Date(s).getTime() > t).sort();
        return reply(200, { ok: true, now: now().toISOString(), taken });
    };

    /* ----- Public: POST /book ----- */
    const book = async (req) => {
        if (Buffer.byteLength(req.body || '') > limits.bodyBytes) return fail(400, 'invalid', { field: 'body' });
        let input;
        try {
            input = JSON.parse(req.body || '');
        } catch {
            return fail(400, 'invalid', { field: 'body' });
        }
        if (!input || typeof input !== 'object') return fail(400, 'invalid', { field: 'body' });

        const name = clean(input.name, 80);
        const email = clean(input.email, 120);
        if (!name) return fail(400, 'invalid', { field: 'name' });
        if (!EMAIL.test(email)) return fail(400, 'invalid', { field: 'email' });
        const zone = clean(input.visitorTimeZone, 64);

        const slot = schedule.slots.get(String(input.start || ''));
        if (!slot) return fail(400, 'slot');
        if (slot.start.getTime() <= now().getTime()) return fail(409, 'past');

        const hour = now().toISOString().slice(0, 13);
        const ipKey = createHash('sha256').update(`${settings.ipSalt}|${req.ip || ''}`).digest('hex').slice(0, 24);
        const tries = await store.bump(`RATE#${ipKey}#${hour}`, Math.floor(now().getTime() / 1000) + 2 * 3600);
        if (tries > limits.perIpPerHour) return fail(429, 'rate');

        const startIso = slot.start.toISOString();
        const rows = await store.list();
        if (rows.some((i) => i.start === startIso)) return fail(409, 'taken');
        const mine = rows.filter((i) => i.kind === 'booking' && new Date(i.start).getTime() > now().getTime() && i.email.toLowerCase() === email.toLowerCase());
        if (mine.length >= limits.perEmail) return fail(409, 'limit', { max: limits.perEmail });

        const booking = {
            kind: 'booking',
            start: startIso,
            end: slot.end.toISOString(),
            id: randomBytes(6).toString('hex'),
            token: randomBytes(16).toString('hex'),
            name,
            email,
            company: clean(input.company, 80),
            note: clean(input.note, 280),
            place: input.place === 'yours' ? 'yours' : 'ours',
            tz: /^[A-Za-z0-9_+\-/]+$/.test(zone) ? zone : '',
            createdAt: now().toISOString(),
            ttl: expires,
        };
        if (!(await store.create(booking))) return fail(409, 'taken');

        const [mailed] = await mailBooked(booking);
        log({ at: 'booked', start: booking.start, id: booking.id, mailed });
        return reply(200, { ok: true, id: booking.id, uid: uidOf(booking), start: booking.start, end: booking.end, mailed });
    };

    // The link in the emails: ?cancel=<start>.<token>
    const find = async (ref) => {
        const [when, token] = String(ref || '').split('.');
        const start = expand(when);
        if (!start || !/^[0-9a-f]{32}$/.test(token || '')) return null;
        const item = await store.get(start);
        return item && item.kind === 'booking' && sameToken(item.token, token) ? item : null;
    };

    /* ----- Public: GET /booking?ref= ----- */
    const lookup = async (req) => {
        const b = await find(req.query && req.query.ref);
        if (!b) return fail(404, 'notfound');
        const d = describe(b);
        return reply(200, { ok: true, start: b.start, end: b.end, place: d.placeVisitor, past: d.start.getTime() <= now().getTime() });
    };

    /* ----- Public: POST /cancel ----- */
    const cancel = async (req) => {
        let input;
        try {
            input = JSON.parse(req.body || '');
        } catch {
            return fail(400, 'invalid', { field: 'body' });
        }
        const b = await find(input && input.ref);
        if (!b) return fail(404, 'notfound');
        if (new Date(b.start).getTime() <= now().getTime()) return fail(409, 'past');
        const removed = await store.remove(b.start, { kind: 'booking', token: b.token });
        if (!removed) return fail(404, 'notfound');
        await mailCancelled(removed, false);
        log({ at: 'cancelled', start: removed.start, id: removed.id, by: 'visitor' });
        return reply(200, { ok: true });
    };

    const http = async (req) => {
        const path = (req.path || '/').replace(/\/+$/, '') || '/';
        if (req.method === 'GET' && (path === '/slots' || path === '/')) return slots();
        if (req.method === 'POST' && path === '/book') return book(req);
        if (req.method === 'GET' && path === '/booking') return lookup(req);
        if (req.method === 'POST' && path === '/cancel') return cancel(req);
        return fail(404, 'notfound');
    };

    /* ----- Team only: called with AWS credentials, never through the public URL ----- */
    const range = (from, to) => {
        const a = slotKey(schedule, from);
        const b = to ? slotKey(schedule, to) : '';
        return [...schedule.slots.keys()].filter((k) => (b ? k >= a && k < b : k === a));
    };

    const admin = async (cmd) => {
        if (cmd.admin === 'list') {
            const items = (await store.list()).sort((x, y) => (x.start < y.start ? -1 : 1));
            return {
                ok: true,
                open: [...schedule.slots.keys()].filter((k) => new Date(k).getTime() > now().getTime()).length - items.filter((i) => new Date(i.start).getTime() > now().getTime()).length,
                items: items.map((i) => ({ kind: i.kind, start: i.start, when: fmt.short(new Date(i.start)), name: i.name || '', company: i.company || '', email: i.email || '', place: i.place || '', note: i.note || '' })),
            };
        }
        if (cmd.admin === 'block') {
            const keys = range(cmd.from, cmd.to);
            if (!keys.length) return { ok: false, error: 'slot' };
            const done = [];
            const busy = [];
            for (const k of keys) {
                const ok = await store.create({ kind: 'block', start: k, end: schedule.slots.get(k).end.toISOString(), note: clean(cmd.note, 80), createdAt: now().toISOString(), ttl: expires });
                (ok ? done : busy).push(fmt.short(new Date(k)));
            }
            return { ok: true, blocked: done, alreadyTaken: busy };
        }
        if (cmd.admin === 'unblock') {
            const done = [];
            for (const k of range(cmd.from, cmd.to)) {
                if (await store.remove(k, { kind: 'block' })) done.push(fmt.short(new Date(k)));
            }
            return { ok: true, opened: done };
        }
        if (cmd.admin === 'cancel') {
            const key = slotKey(schedule, cmd.from);
            const removed = await store.remove(key, { kind: 'booking' });
            if (!removed) return { ok: false, error: 'notfound' };
            const mailed = cmd.quiet ? [false, false] : await mailCancelled(removed, true);
            log({ at: 'cancelled', start: removed.start, id: removed.id, by: 'host' });
            return { ok: true, cancelled: fmt.short(new Date(removed.start)), name: removed.name, visitorTold: mailed[0] };
        }
        return { ok: false, error: 'unknown' };
    };

    return { http, admin };
}

/* ---------- A store that lives in memory (dev server and tests) ---------- */
export function memoryStore() {
    const rows = new Map();
    const counts = new Map();
    return {
        rows,
        list: async () => [...rows.values()].map((r) => ({ ...r })),
        get: async (start) => (rows.has(start) ? { ...rows.get(start) } : null),
        create: async (item) => {
            if (rows.has(item.start)) return false;
            rows.set(item.start, { ...item });
            return true;
        },
        remove: async (start, { kind, token } = {}) => {
            const r = rows.get(start);
            if (!r || (kind && r.kind !== kind) || (token && r.token !== token)) return null;
            rows.delete(start);
            return { ...r };
        },
        bump: async (key) => {
            counts.set(key, (counts.get(key) || 0) + 1);
            return counts.get(key);
        },
    };
}
