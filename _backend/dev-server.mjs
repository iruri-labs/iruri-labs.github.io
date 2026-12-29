#!/usr/bin/env node
/*
 * The booking service on this machine, for working on the page without AWS.
 * Bookings live in memory and no email leaves: each message is printed, and saved
 * as a .eml file when MAIL_DIR is set.
 *
 *   node dev-server.mjs            # http://localhost:8787
 *   PORT=9000 MAIL_DIR=/tmp/mail node dev-server.mjs
 *
 * Point booking.api in ces-config.js at it while you work; do not commit that.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { join } from 'node:path';
import { readSchedule } from './schedule.mjs';
import { buildSchedule, createService, memoryStore } from './src/core.mjs';

const port = Number(process.env.PORT || 8787);
const mailDir = process.env.MAIL_DIR;
if (mailDir) mkdirSync(mailDir, { recursive: true });
let mailCount = 0;

const service = createService({
    schedule: buildSchedule(readSchedule(new URL('../ces-config.js', import.meta.url).pathname)),
    store: memoryStore(),
    mailer: {
        send: async ({ to, raw }) => {
            const subject = (/^Subject: (.*)$/m.exec(raw) || [])[1];
            console.log(`mail to ${to.join(', ')}: ${subject}`);
            if (mailDir) writeFileSync(join(mailDir, `${String(++mailCount).padStart(3, '0')}.eml`), raw);
        },
    },
    settings: {
        from: { name: 'Iruri Labs', address: 'meetings@example.com' },
        notify: ['team@example.com'],
        siteUrl: process.env.SITE_URL || 'http://localhost:8000/ces/',
        ipSalt: 'dev',
        banner: { type: 'image/jpeg', filename: 'iruri-labs-ces.jpg', data: readFileSync(new URL('./src/banner.jpg', import.meta.url)) },
    },
    now: () => (process.env.NOW ? new Date(process.env.NOW) : new Date()),
    log: (entry) => console.log(JSON.stringify(entry)),
});

http.createServer((req, res) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST' };
    if (req.method === 'OPTIONS') {
        res.writeHead(204, cors).end();
        return;
    }
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', async () => {
        const url = new URL(req.url, 'http://localhost');
        try {
            const out = await service.http({ method: req.method, path: url.pathname, query: Object.fromEntries(url.searchParams), body, ip: req.socket.remoteAddress });
            res.writeHead(out.status, { ...cors, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }).end(JSON.stringify(out.body));
        } catch (err) {
            console.error(err);
            res.writeHead(500, { ...cors, 'content-type': 'application/json' }).end(JSON.stringify({ ok: false, error: 'server' }));
        }
    });
}).listen(port, '127.0.0.1', () => console.log(`Booking dev server on http://localhost:${port}`));
