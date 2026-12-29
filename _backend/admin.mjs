#!/usr/bin/env node
/*
 * The team's commands for the booking service. They go to the function directly with
 * the AWS CLI's own login, so there is no password to keep and nothing on the public URL.
 *
 *   node admin.mjs list
 *   node admin.mjs block   "2027-01-07 14:00" ["2027-01-07 16:30"] [--note "keynote"]
 *   node admin.mjs unblock "2027-01-07 14:00" ["2027-01-07 16:30"]
 *   node admin.mjs cancel  "2027-01-07 10:15" [--quiet]
 *
 * Times are on the show-floor clock (Las Vegas). One time means that one meeting slot;
 * two mean every slot from the first up to, not including, the second.
 * `cancel` emails the visitor unless --quiet is given.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const REGION = process.env.AWS_REGION || 'ap-northeast-2';
const STACK = process.env.STACK || 'iruri-ces-booking';

const args = process.argv.slice(2);
const flag = (name) => {
    const i = args.indexOf(name);
    if (i === -1) return undefined;
    const takesValue = name === '--note';
    const [, value] = args.splice(i, takesValue ? 2 : 1);
    return takesValue ? value || '' : true;
};
const note = flag('--note');
const quiet = flag('--quiet');
const [command, from, to] = args;

if (!['list', 'block', 'unblock', 'cancel'].includes(command) || (command !== 'list' && !from)) {
    console.error(readFileSync(new URL(import.meta.url), 'utf8').split('*/')[0].replace(/^#!.*\n\/\*\n?/, '').replace(/^ \* ?/gm, ''));
    process.exit(2);
}

const dir = mkdtempSync(join(tmpdir(), 'ces-admin-'));
const out = join(dir, 'out.json');
const run = spawnSync('aws', [
    'lambda', 'invoke',
    '--region', REGION,
    '--function-name', STACK,
    '--cli-binary-format', 'raw-in-base64-out',
    '--payload', JSON.stringify({ admin: command, from, to, note, quiet }),
    out,
], { encoding: 'utf8' });

if (run.status !== 0) {
    console.error(run.stderr.trim() || 'The AWS CLI call failed.');
    rmSync(dir, { recursive: true, force: true });
    process.exit(1);
}
const result = JSON.parse(readFileSync(out, 'utf8'));
rmSync(dir, { recursive: true, force: true });

if (!result.ok) {
    const why = { slot: 'No meeting slot at that time.', notfound: 'No booking at that time.' }[result.error] || JSON.stringify(result);
    console.error(why);
    process.exit(1);
}

if (command === 'list') {
    if (!result.items.length) console.log('No bookings yet.');
    for (const i of result.items) {
        const who = i.kind === 'block' ? `(blocked${i.note ? ': ' + i.note : ''})` : [i.name, i.company && `(${i.company})`, `<${i.email}>`, i.place === 'yours' ? '· at their booth' : '', i.note && `· ${i.note}`].filter(Boolean).join(' ');
        console.log(`${i.when.padEnd(26)} ${who}`);
    }
    console.log(`\n${result.open} open slots left.`);
} else if (command === 'block') {
    if (result.blocked.length) console.log('Blocked: ' + result.blocked.join('; '));
    if (result.alreadyTaken.length) console.log('Left as they are (already booked or blocked): ' + result.alreadyTaken.join('; '));
} else if (command === 'unblock') {
    console.log(result.opened.length ? 'Open again: ' + result.opened.join('; ') : 'Nothing was blocked there.');
} else {
    console.log(`Cancelled ${result.cancelled} with ${result.name}. ` + (quiet ? 'No email was sent.' : result.visitorTold ? 'The visitor was emailed.' : 'The email to the visitor did not go out; tell them yourself.'));
}
