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

    // Home page. The first-visit modal is shown once per browser. From `hideFrom` on
    // (the day after the show) the modal and the floating CES link no longer appear.
    promo: {
        // 'card'  — a card in the bottom-right corner (a sheet from the bottom on phones);
        //           the page behind it stays usable.
        // 'modal' — a centred window that covers the page until it is closed.
        style: 'card',
        storageKey: 'iruri-ces-2027-modal-seen',
        hideFrom: '2027-01-10T00:00:00-08:00'
    },

    booking: {
        // Where a request goes. The first one that is set wins:
        //  1. embedUrl — a scheduling page (Calendly, Google Calendar appointment
        //     schedule, Cal.com) shown inside the booking card.
        //  2. endpoint — the address of our booking server, e.g. 'https://meet.example.com'.
        //     Times that are already booked come from <endpoint>/slots and are not
        //     offered; a booking is sent to <endpoint>/bookings as JSON with POST.
        //     The visitor and contactEmail each get a mail from the server. If the
        //     server does not answer, the page falls back to 3.
        //  3. neither — the visitor's mail app opens with the request filled in,
        //     addressed to contactEmail. Nothing reserves the slot in this mode.
        embedUrl: '',
        endpoint: '',

        host: { name: 'Daeyu Kim', title: 'CEO', company: 'Iruri Labs' },
        durationMinutes: 15,

        // Exhibit hours, local time. Checked against
        // https://www.ces.tech/plan-your-visit/dates-and-hours/ on 2026-12-26.
        // `blocked` ranges are never offered.
        days: [
            { date: '2027-01-06', open: '10:00', close: '18:00', blocked: [] },
            { date: '2027-01-07', open: '09:00', close: '18:00', blocked: [['14:00', '16:30']] },
            { date: '2027-01-08', open: '09:00', close: '18:00', blocked: [] },
            { date: '2027-01-09', open: '09:00', close: '16:00', blocked: [] }
        ]
    }
};
