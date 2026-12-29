// Prints the meeting schedule from ../ces-config.js as JSON: the one place the days,
// hours and host are written down. deploy.sh hands it to the function, so the page
// and the service never disagree about which times exist.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export function readSchedule(file) {
    const box = { window: {} };
    vm.runInNewContext(readFileSync(file, 'utf8'), box, { filename: file });
    const c = box.window.IRURI_CES;
    return {
        eventName: c.event.name,
        city: c.event.city,
        venue: c.event.venue,
        booth: c.event.booth,
        timeZone: c.event.timeZone,
        timeZoneLabel: c.event.timeZoneLabel,
        utcOffset: c.event.utcOffset,
        durationMinutes: c.booking.durationMinutes,
        host: c.booking.host,
        days: c.booking.days,
    };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
    const file = process.argv[2] || new URL('../ces-config.js', import.meta.url).pathname;
    process.stdout.write(JSON.stringify(readSchedule(file)));
}
