/*
 * CES 2027 settings — the one place to change the booth, contact email,
 * meeting slots and where meeting requests go.
 *
 * Used by index.html (CES section + first-visit modal) and ces/index.html.
 */
window.IRURI_CES = {
    event: {
        name: 'CES 2027',
        city: 'Las Vegas',
        dateLabel: 'Jan 6–9, 2027',
        dateShort: 'Jan 6–9',
        venue: 'Venetian Expo',
        booth: '50759',
        // Show-floor clock. Las Vegas is on Pacific Standard Time in January.
        timeZone: 'America/Los_Angeles',
        timeZoneLabel: 'PT',
        utcOffset: '-08:00'
    },

    contactEmail: 'admin@iruri-labs.com',

    // Home page: the CES card in the bottom-right corner. From `hideFrom` on (the day
    // after the show) it no longer appears.
    promo: {
        // 'card'  — a card in the bottom-right corner (a sheet from the bottom on phones);
        //           the page behind it stays usable. It opens on every visit; closing it
        //           leaves a small card with a thumbnail in the same corner.
        // 'modal' — a centred window that covers the page until it is closed. Shown once
        //           per browser (remembered under storageKey).
        style: 'card',
        storageKey: 'iruri-ces-2027-modal-seen',
        hideFrom: '2027-01-10T00:00:00-08:00'
    },

    booking: {
        // How a meeting gets booked. The first one that is set wins:
        //  1. embedUrl — a scheduling page (Calendly, Google Calendar appointment
        //     schedule, Cal.com) shown inside the booking card.
        //  2. api — the booking service in _backend/ (see its README). It keeps the
        //     taken times, books the meeting and emails both sides an invitation.
        //  3. neither — the visitor's mail app opens with the request filled in,
        //     addressed to contactEmail. Nothing reserves the slot in this mode.
        embedUrl: '',
        api: 'https://quwgvbdnodee2e7ipphbm7s3oy0mepzc.lambda-url.ap-northeast-2.on.aws',

        host: { name: 'Daeyu Kim', title: 'CEO', company: 'Iruri Labs' },
        durationMinutes: 15,

        // Exhibit hours, local time. Checked against
        // https://www.ces.tech/plan-your-visit/dates-and-hours/ on 2026-12-26.
        // `blocked` ranges are never offered.
        // With `api` set, the service keeps its own copy of the host, the length and
        // these days: run _backend/deploy.sh after changing them. To close single
        // times during the show without a deploy, use _backend/admin.mjs block.
        days: [
            { date: '2027-01-06', open: '10:00', close: '18:00', blocked: [] },
            { date: '2027-01-07', open: '09:00', close: '18:00', blocked: [['14:00', '16:30']] },
            { date: '2027-01-08', open: '09:00', close: '18:00', blocked: [] },
            { date: '2027-01-09', open: '09:00', close: '16:00', blocked: [] }
        ]
    }
};
