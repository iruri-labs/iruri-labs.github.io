/*
 * CES 2027 — fills in the settings from ces-config.js, runs the first-visit
 * modal and the floating link on the home page, and the meeting booking on /ces.
 */
(function () {
    'use strict';

    var config = window.IRURI_CES;
    if (!config) return;

    var ev = config.event;
    var booking = config.booking;
    var place = ev.venue + ', Booth ' + ev.booth;

    /* ---------- Settings → text ---------- */
    var values = {
        'event-name': ev.name,
        'city': ev.city,
        'dates': ev.dateLabel,
        'dates-short': ev.dateShort,
        'venue': ev.venue,
        'booth': 'Booth ' + ev.booth,
        'booth-number': ev.booth,
        'place': place,
        'where': ev.dateLabel + ' · ' + place + ' · ' + ev.city,
        'host-name': booking.host.name,
        'host-role': booking.host.title + ', ' + booking.host.company,
        'duration': booking.durationMinutes + ' min',
        'minutes': String(booking.durationMinutes),
        'zone-name': ev.city + ' time (' + ev.timeZoneLabel + ')'
    };

    document.querySelectorAll('[data-ces]').forEach(function (el) {
        var key = el.getAttribute('data-ces');
        if (key === 'email-link') {
            el.href = 'mailto:' + config.contactEmail;
            el.textContent = config.contactEmail;
        } else if (key === 'email-href') {
            el.href = 'mailto:' + config.contactEmail; // keeps its own label
        } else if (values[key] !== undefined) {
            el.textContent = values[key];
        }
    });

    var year = document.getElementById('copyright-year');
    if (year) year.textContent = String(new Date().getFullYear());

    // /ces: the header is see-through over the hero picture and solid once the page moves.
    (function nav() {
        var bar = document.querySelector('.ces-nav');
        if (!bar) return;
        var update = function () { bar.classList.toggle('is-stuck', window.scrollY > 24); };
        window.addEventListener('scroll', update, { passive: true });
        update();
    })();

    var promoOn = Date.now() < new Date(config.promo.hideFrom).getTime();

    /* ---------- Home: the small card that stays in the corner ---------- */
    var chip = function () {
        var card = document.getElementById('ces-chip');
        if (!card || !promoOn) return;
        var root = document.documentElement;
        var key = config.promo.storageKey + '-corner-hidden';
        var dismissed = false;
        try {
            dismissed = sessionStorage.getItem(key) === '1';
        } catch (e) { /* no storage: it comes back on the next page load */ }
        // It gives way to the first-visit card, which opens in the same corner.
        var update = function () {
            card.hidden = dismissed || ['ces-card-pending', 'ces-card-open', 'ces-modal-open'].some(function (c) {
                return root.classList.contains(c);
            });
        };
        document.addEventListener('ces-promo-change', update);
        card.querySelector('[data-ces-chip-close]').addEventListener('click', function () {
            dismissed = true;
            try {
                sessionStorage.setItem(key, '1');
            } catch (e) { /* see above */ }
            update();
        });
        update();
    };

    /* ---------- Home: the CES card in the corner (or a modal if the settings say so) ---------- */
    (function promo() {
        var dialog = document.getElementById('ces-modal');
        if (!dialog || typeof dialog.showModal !== 'function' || !promoOn) return;

        var asModal = config.promo.style === 'modal';
        var key = config.promo.storageKey;
        // The card opens on every visit and stays until it is closed. A modal covers the
        // page, so that one is shown once per browser.
        if (asModal) {
            try {
                if (localStorage.getItem(key)) return;
            } catch (e) {
                return; // no storage: we could not keep it to one showing, so skip it
            }
        }
        var root = document.documentElement;
        var changed = function () { document.dispatchEvent(new Event('ces-promo-change')); };

        var open = function () {
            root.classList.remove('ces-card-pending');
            if (asModal) {
                try {
                    localStorage.setItem(key, new Date().toISOString());
                } catch (e) {
                    changed();
                    return;
                }
                root.classList.add('ces-modal-open');
                dialog.showModal();
                changed();
                return;
            }
            // The card does not take the page over: no backdrop, no focus move, the page scrolls.
            dialog.classList.add('ces-modal--card');
            dialog.setAttribute('open', '');
            root.classList.add('ces-card-open');
            fit();
            changed();
        };

        // Where the full card would lie over the hero's headline, text or buttons (narrower
        // or shorter windows), use the short form instead.
        var fit = function () {
            if (asModal || !dialog.open) return;
            dialog.classList.remove('ces-modal--compact');
            if (window.matchMedia('(max-width: 1023px)').matches) return; // sheet form
            var c = dialog.getBoundingClientRect();
            var covers = Array.prototype.some.call(document.querySelectorAll('#hero .content h1, #hero .content p, #hero .hero-actions'), function (el) {
                var r = el.getBoundingClientRect();
                return r.right > c.left && r.left < c.right && r.bottom > c.top - 16 && r.top < c.bottom;
            });
            dialog.classList.toggle('ces-modal--compact', covers);
        };
        var pastFirstScreen = function () { return window.scrollY > window.innerHeight * 0.5; };
        window.addEventListener('resize', fit);

        var close = function () {
            if (!dialog.open) return;
            var hadFocus = !asModal && dialog.contains(document.activeElement);
            dialog.close();
            root.classList.remove('ces-modal-open', 'ces-card-open');
            changed();
            if (!hadFocus) return;
            // Hand keyboard focus to a CES link that is on screen: the header item, or the
            // corner card that takes this one's place.
            var onScreen = function (el) {
                if (!el || el.hidden) return false;
                var r = el.getBoundingClientRect();
                return r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight;
            };
            var next = [document.querySelector('.nav-ces'), document.querySelector('#ces-chip a')].filter(onScreen)[0];
            if (next) next.focus();
        };

        dialog.addEventListener('close', function () {
            root.classList.remove('ces-modal-open', 'ces-card-open');
            changed();
        });
        dialog.querySelector('[data-ces-close]').addEventListener('click', close);

        if (!asModal) {
            // A dialog that is not modal does not close on Escape by itself.
            document.addEventListener('keydown', function (e) {
                if (e.key === 'Escape' && dialog.open && !e.defaultPrevented) close();
            });
            // Where the card is a sheet across the bottom (phones, narrow windows) it gets out
            // of the reader's way past the first screen and the small corner card takes over.
            // On a wide window it stays in its corner until it is closed.
            var queued = false;
            window.addEventListener('scroll', function () {
                if (queued || !dialog.open) return;
                queued = true;
                window.requestAnimationFrame(function () {
                    queued = false;
                    if (!dialog.open) return;
                    if (pastFirstScreen() && window.matchMedia('(max-width: 1023px)').matches) close();
                    else fit();
                });
            }, { passive: true });
            root.classList.add('ces-card-pending');
            window.setTimeout(open, 600);
            return;
        }

        // A backdrop click closes it when the press both starts and ends outside the box,
        // so dragging a text selection out of the dialog does not close it.
        var outside = function (e) {
            var r = dialog.getBoundingClientRect();
            return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        };
        var pressedOutside = false;
        dialog.addEventListener('pointerdown', function (e) {
            pressedOutside = e.target === dialog && outside(e);
        });
        dialog.addEventListener('click', function (e) {
            if (pressedOutside && e.target === dialog && outside(e)) dialog.close();
            pressedOutside = false;
        });
        // Keep Tab inside the dialog instead of letting it reach the browser's own controls.
        dialog.addEventListener('keydown', function (e) {
            if (e.key !== 'Tab') return;
            var items = dialog.querySelectorAll('a[href], button');
            var first = items[0];
            var last = items[items.length - 1];
            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
        });

        root.classList.add('ces-card-pending');
        window.setTimeout(open, 600);
    })();

    chip();

    /* ---------- /ces: booking ---------- */
    var mainEl = document.getElementById('ces-cal-main');
    if (!mainEl) return;

    var byId = function (id) { return document.getElementById(id); };
    var show = function (el, on) { el.hidden = !on; };

    // "Book 15 minutes on <product>": the product name goes into the note and shows in
    // the meeting details. Runs before the outside-scheduler branch; there the form is gone.
    var state, steps, start;
    var topics = [];
    var topicButtons = document.querySelectorAll('[data-ces-topic]');
    topicButtons.forEach(function (b) { topics.push(b.getAttribute('data-ces-topic')); });
    var setTopic = function (topic) {
        var note = byId('ces-note');
        var row = byId('ces-topic');
        if (!note || !row) return;
        var typed = note.value.trim();
        // Drop a product picked earlier, keep what the visitor wrote themselves.
        topics.forEach(function (t) {
            if (typed === t) typed = '';
            else if (typed.indexOf(t + ': ') === 0) typed = typed.slice(t.length + 2);
        });
        note.value = (typed ? topic + ': ' + typed : topic).slice(0, note.maxLength > 0 ? note.maxLength : 140);
        byId('ces-topic-text').textContent = topic;
        show(row, true);
        // A request that is already on the confirmation screen stays as it was sent:
        // picking a product there starts a new request.
        if (state && state.request) {
            state.request = null;
            start();
        }
        var choosing = steps && !steps.time.hidden;
        byId('ces-live').textContent = topic + ' added to your note.' + (choosing ? ' Select a day and a time.' : '');
    };
    topicButtons.forEach(function (b) {
        b.addEventListener('click', function () { setTopic(b.getAttribute('data-ces-topic')); });
    });
    if (byId('ces-note') && byId('ces-topic')) {
        // If the visitor deletes the product from the note, stop showing it as the topic.
        byId('ces-note').addEventListener('input', function () {
            var row = byId('ces-topic');
            if (!row.hidden && this.value.indexOf(byId('ces-topic-text').textContent) === -1) show(row, false);
        });
    }

    // 1. An outside scheduling page, shown in the card.
    if (/^https:\/\//.test(booking.embedUrl || '')) {
        var frame = document.createElement('iframe');
        frame.className = 'ces-embed';
        frame.src = booking.embedUrl;
        frame.title = 'Book a meeting with ' + booking.host.name;
        frame.loading = 'lazy';
        var alt = document.createElement('p');
        alt.className = 'ces-embed-alt';
        alt.innerHTML = 'Not loading? <a target="_blank" rel="noopener">Open the booking page in a new tab</a>.';
        alt.querySelector('a').href = booking.embedUrl;
        mainEl.textContent = '';
        mainEl.appendChild(frame);
        mainEl.appendChild(alt);
        return;
    }

    // 2. The booking service in _backend/: it holds the times that are taken, books the
    //    meeting and sends the emails. 3. Without it, the visitor's mail app opens.
    var api = /^https?:\/\//.test(booking.api || '') ? booking.api.replace(/\/+$/, '') : '';
    var stepMs = booking.durationMinutes * 60000;

    // Times someone else already holds, by ISO start time. Empty until the service answers.
    var taken = {};
    var takenAt = 0;
    var call = function (path, options) {
        var abort = typeof AbortController === 'function' ? new AbortController() : null;
        var timer = window.setTimeout(function () { if (abort) abort.abort(); }, 12000);
        var o = Object.assign({ cache: 'no-store', signal: abort ? abort.signal : undefined }, options);
        return fetch(api + path, o).then(function (res) {
            return res.json().then(function (data) { return { status: res.status, data: data || {} }; });
        }).then(function (out) {
            window.clearTimeout(timer);
            return out;
        }, function (err) {
            window.clearTimeout(timer);
            throw err;
        });
    };
    // Always settles: if the service cannot be reached every time is shown, and the
    // booking itself still refuses a time that is gone.
    var loadTaken = function () {
        if (!api) return Promise.resolve();
        return call('/slots').then(function (out) {
            if (!out.data.ok) return;
            taken = {};
            out.data.taken.forEach(function (iso) { taken[iso] = true; });
            takenAt = Date.now();
        }).catch(function () { /* see above */ });
    };

    var fmt = function (options, zone) {
        var o = Object.assign({}, options);
        if (zone) o.timeZone = zone;
        return new Intl.DateTimeFormat('en-US', o);
    };
    var showTime = fmt({ hour: 'numeric', minute: '2-digit' }, ev.timeZone);
    var showHour = fmt({ hour: 'numeric', hour12: false }, ev.timeZone);
    var showDay = fmt({ weekday: 'short', month: 'short', day: 'numeric' }, ev.timeZone);
    var showWeekday = fmt({ weekday: 'long' }, ev.timeZone);
    var showMonthDay = fmt({ month: 'short', day: 'numeric' }, ev.timeZone);
    var localTime = fmt({ hour: 'numeric', minute: '2-digit' });
    var localDay = fmt({ weekday: 'short', month: 'short', day: 'numeric' });
    var localWeekday = fmt({ weekday: 'short' });

    var visitorZone = '';
    try {
        visitorZone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    } catch (e) { /* older browsers */ }

    var at = function (date, hm) { return new Date(date + 'T' + hm + ':00' + ev.utcOffset); };

    // The visitor is on show time if a slot reads the same on both clocks.
    var probe = at(booking.days[0].date, booking.days[0].open);
    var sameClock = showDay.format(probe) + showTime.format(probe) === localDay.format(probe) + localTime.format(probe);

    var hourLabel = function (d) { return showTime.format(d).replace(':00', ''); };

    var days = booking.days.map(function (day) {
        var open = at(day.date, day.open);
        var close = at(day.date, day.close);
        var blocked = (day.blocked || []).map(function (r) { return [at(day.date, r[0]), at(day.date, r[1])]; });
        var slots = [];
        for (var t = open.getTime(); t + stepMs <= close.getTime(); t += stepMs) {
            var start = new Date(t);
            var end = new Date(t + stepMs);
            var isBlocked = blocked.some(function (b) { return start < b[1] && end > b[0]; });
            if (!isBlocked) slots.push({ start: start, end: end });
        }
        return {
            date: day.date,
            weekday: showWeekday.format(open),
            monthDay: showMonthDay.format(open),
            hours: hourLabel(open) + ' – ' + hourLabel(close),
            slots: slots
        };
    });

    var openSlots = function (day) {
        var now = Date.now();
        return day.slots.filter(function (s) { return s.start.getTime() > now && !taken[s.start.toISOString()]; });
    };

    state = { day: null, slot: null, lastSlotButton: null, request: null };
    var interactive = false;
    var live = byId('ces-live');
    steps = { wait: byId('ces-step-wait'), time: byId('ces-step-time'), details: byId('ces-step-details'), done: byId('ces-step-done'), cancel: byId('ces-step-cancel'), closed: byId('ces-step-closed') };

    var go = function (name, focusEl, message) {
        Object.keys(steps).forEach(function (k) { show(steps[k], k === name); });
        if (message) live.textContent = message;
        if (focusEl) focusEl.focus({ preventScroll: true });
        // The first drawing can come after the browser has put a reloaded page back where
        // the visitor was reading. It must not pull them up to the booking card.
        if (!interactive) return;
        // Bring the new step into view: the whole card on wide screens, the step itself
        // when the host panel is stacked above it.
        var stacked = window.matchMedia('(max-width: 860px)').matches;
        var target = stacked ? mainEl : byId('ces-cal');
        var top = target.getBoundingClientRect().top;
        if (top < 0 || (stacked && focusEl && top > window.innerHeight * 0.5)) target.scrollIntoView({ block: 'start' });
    };

    var slotLabel = function (s) {
        return showDay.format(s.start) + ', ' + showTime.format(s.start) + ' – ' + showTime.format(s.end) + ' ' + ev.timeZoneLabel;
    };
    var slotLocalLabel = function (s) {
        return localDay.format(s.start) + ', ' + localTime.format(s.start) + ' your time';
    };

    byId('ces-your-zone').textContent = sameClock || !visitorZone ? '' : 'Your time zone: ' + visitorZone.replace(/_/g, ' ');

    /* Step 1 */
    var daysEl = byId('ces-days');
    var slotsEl = byId('ces-slots');

    var renderSlots = function () {
        slotsEl.textContent = '';
        var day = state.day;
        byId('ces-time-title').textContent = 'Select a time on ' + day.weekday + ', ' + day.monthDay;
        byId('ces-time-zone').textContent = sameClock
            ? 'Times are ' + ev.city + ' time (' + ev.timeZoneLabel + ').'
            : 'Times are ' + ev.city + ' time (' + ev.timeZoneLabel + '), with your local time underneath.';

        var parts = [['Morning', []], ['Afternoon', []]];
        openSlots(day).forEach(function (s) {
            parts[Number(showHour.format(s.start)) % 24 < 12 ? 0 : 1][1].push(s);
        });

        parts.forEach(function (part) {
            if (!part[1].length) return;
            var title = document.createElement('p');
            title.className = 'ces-times__part';
            title.textContent = part[0];
            var grid = document.createElement('div');
            grid.className = 'ces-slots';
            part[1].forEach(function (s) {
                var b = document.createElement('button');
                b.type = 'button';
                b.className = 'ces-slot';
                var main = document.createElement('b');
                main.textContent = showTime.format(s.start);
                b.appendChild(main);
                if (!sameClock) {
                    var sub = document.createElement('span');
                    sub.textContent = localWeekday.format(s.start) + ' ' + localTime.format(s.start);
                    b.appendChild(sub);
                    b.setAttribute('aria-label', showTime.format(s.start) + ' ' + ev.timeZoneLabel + ', ' + slotLocalLabel(s));
                } else {
                    b.setAttribute('aria-label', showTime.format(s.start) + ' ' + ev.timeZoneLabel);
                }
                b.addEventListener('click', function () { pickSlot(s, b); });
                grid.appendChild(b);
            });
            slotsEl.appendChild(title);
            slotsEl.appendChild(grid);
        });
    };

    var renderDays = function () {
        daysEl.textContent = '';
        days.forEach(function (day) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'ces-day';
            b.disabled = openSlots(day).length === 0;
            b.setAttribute('aria-pressed', String(day === state.day));
            var name = document.createElement('b');
            name.textContent = day.weekday.slice(0, 3) + ', ' + day.monthDay;
            var hours = document.createElement('span');
            hours.textContent = b.disabled ? 'No times left' : day.hours;
            b.appendChild(name);
            b.appendChild(hours);
            b.addEventListener('click', function () {
                state.day = day;
                daysEl.querySelectorAll('.ces-day').forEach(function (other) {
                    other.setAttribute('aria-pressed', String(other === b));
                });
                renderSlots();
                live.textContent = 'Showing times for ' + day.weekday + ', ' + day.monthDay + '.';
            });
            daysEl.appendChild(b);
        });
    };

    var pickedEl = byId('ces-picked');
    var setPicked = function (slot) {
        show(pickedEl, !!slot);
        if (!slot) return;
        byId('ces-picked-text').textContent = slotLabel(slot);
        byId('ces-picked-local').textContent = sameClock ? '' : slotLocalLabel(slot);
    };

    var timeAlert = byId('ces-time-alert');
    // Draws the days and times. False when no time is left at all.
    var draw = function () {
        // Keep the day the visitor was looking at if it still has a time.
        var keep = state.day && openSlots(state.day).length ? state.day : null;
        state.day = keep || days.filter(function (d) { return openSlots(d).length; })[0] || null;
        if (!state.day) return false;
        renderDays();
        renderSlots();
        return true;
    };
    start = function (message) {
        state.slot = null;
        setPicked(null);
        timeAlert.textContent = message || '';
        show(timeAlert, !!message);
        if (!draw()) {
            go('closed');
            return false;
        }
        go('time');
        return true;
    };

    // A page left open, or one the visitor comes back to, shows what is open now.
    // It redraws in place: the page does not scroll and the step does not change.
    var refresh = function () {
        if (!api || steps.time.hidden || Date.now() - takenAt < 30000) return;
        loadTaken().then(function () {
            if (!steps.time.hidden && !draw()) go('closed');
        });
    };
    document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });
    window.addEventListener('focus', refresh);

    /* Step 2 */
    var form = byId('ces-form');
    var fields = {
        name: { input: byId('ces-name'), error: byId('ces-name-error'), ok: function (v) { return v.length > 0; } },
        email: { input: byId('ces-email'), error: byId('ces-email-error'), ok: function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v); } }
    };
    var sendError = byId('ces-send-error');

    var submitLabel = api ? 'Book this time' : 'Request this time';
    byId('ces-submit').textContent = submitLabel;
    byId('ces-form-note').textContent = api
        ? 'You will get a confirmation email with a calendar invitation.'
        : 'This opens your email app with the request filled in.';
    byId('ces-restart').textContent = api ? 'Book another time' : 'Request another time';

    // A page left open during the show can still list a time that has passed.
    var stillOpen = function (slot) {
        if (slot.start.getTime() > Date.now()) return true;
        if (start('That time has passed. Select another time.')) {
            byId('ces-time-title').focus({ preventScroll: true });
            live.textContent = 'That time has passed. Select another time.';
        }
        return false;
    };

    function pickSlot(slot, button) {
        if (!stillOpen(slot)) return;
        state.slot = slot;
        state.lastSlotButton = button;
        setPicked(slot);
        show(sendError, false);
        show(timeAlert, false);
        go('details', byId('ces-name'), 'Selected ' + slotLabel(slot) + '. Enter your details.');
    }

    byId('ces-back').addEventListener('click', function () {
        state.slot = null;
        setPicked(null);
        renderDays();
        renderSlots();
        go('time', byId('ces-time-title'), 'Select a time.');
        refresh();
    });

    var checkField = function (f) {
        var valid = f.ok(f.input.value.trim());
        show(f.error, !valid);
        if (valid) {
            f.input.removeAttribute('aria-invalid');
            f.input.removeAttribute('aria-describedby');
        } else {
            f.input.setAttribute('aria-invalid', 'true');
            f.input.setAttribute('aria-describedby', f.error.id);
        }
        return valid;
    };

    Object.keys(fields).forEach(function (k) {
        fields[k].input.addEventListener('input', function () {
            if (fields[k].input.hasAttribute('aria-invalid')) checkField(fields[k]);
        });
    });

    var buildRequest = function () {
        var data = new FormData(form);
        var text = function (name) { return String(data.get(name) || '').trim(); };
        var ours = data.get('place') !== 'yours';
        return {
            name: text('name'),
            company: text('company'),
            email: text('email'),
            note: text('note'),
            place: ours ? place : 'Your booth',
            ours: ours,
            start: state.slot.start,
            end: state.slot.end,
            when: slotLabel(state.slot),
            whenLocal: sameClock ? '' : slotLocalLabel(state.slot)
        };
    };

    var mailLink = function (r) {
        var who = r.name + (r.company ? ' (' + r.company + ')' : '');
        var lines = [
            'Hello ' + booking.host.name + ',',
            '',
            "I'd like to meet at " + ev.name + '.',
            '',
            'When: ' + r.when + (r.whenLocal ? ' (' + r.whenLocal + ')' : ''),
            'Length: ' + booking.durationMinutes + ' minutes',
            'Where: ' + r.place,
            'Name: ' + r.name,
            r.company ? 'Company: ' + r.company : '',
            'Email: ' + r.email,
            r.note ? 'Note: ' + r.note : '',
            '',
            'Please confirm by replying to this email.'
        ].filter(function (line, i, all) { return line !== '' || all[i - 1] !== ''; });
        return 'mailto:' + config.contactEmail +
            '?subject=' + encodeURIComponent(ev.name + ' meeting request: ' + r.when + ' / ' + who) +
            '&body=' + encodeURIComponent(lines.join('\r\n'));
    };

    // how: 'mail' (the visitor's mail app carries the request) or 'booked' (the service
    // took the time; `mailed` says whether the confirmation email went out).
    var finish = function (r, how, mailed) {
        state.request = r;
        var viaMail = how === 'mail';
        var title = byId('ces-done-title');
        if (viaMail) {
            title.textContent = 'Send the email to finish your request';
            byId('ces-done-text').textContent = 'Your email app should now be open with everything filled in. Press send, and we will email you a confirmation.';
        } else if (mailed) {
            title.textContent = 'Your meeting is booked';
            byId('ces-done-text').textContent = 'We sent a confirmation with a calendar invitation to ' + r.email + '. To cancel or pick another time, use the link in that email.';
        } else {
            title.textContent = 'Your meeting is booked';
            byId('ces-done-text').textContent = 'The confirmation email to ' + r.email + ' did not go out, so add the meeting to your calendar below. To change it, write to ' + config.contactEmail + '.';
        }
        byId('ces-done-when').textContent = r.when + (r.whenLocal ? ' (' + r.whenLocal + ')' : '');
        byId('ces-done-where').textContent = r.place;
        byId('ces-done-with').textContent = booking.host.name + ', ' + booking.host.title + ', ' + booking.host.company;
        var again = byId('ces-mail-again');
        show(again, viaMail);
        show(byId('ces-done-fallback'), viaMail);
        if (viaMail) again.href = mailLink(r);
        go('done', title, title.textContent + '.');
    };

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!state.slot || !stillOpen(state.slot)) return;
        var bad = Object.keys(fields).filter(function (k) { return !checkField(fields[k]); });
        if (bad.length) {
            fields[bad[0]].input.focus();
            return;
        }
        var r = buildRequest();
        show(sendError, false);

        if (!api) {
            finish(r, 'mail');
            window.location.href = mailLink(r);
            return;
        }

        var button = byId('ces-submit');
        button.disabled = true;
        button.textContent = 'Booking…';
        var problem = function (text, withMail) {
            sendError.textContent = text;
            if (withMail) {
                var link = document.createElement('a');
                link.href = mailLink(r);
                link.textContent = 'Send it by email instead';
                sendError.appendChild(document.createTextNode(' '));
                sendError.appendChild(link);
                sendError.appendChild(document.createTextNode('.'));
            }
            show(sendError, true);
        };
        call('/book', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                start: r.start.toISOString(),
                name: r.name,
                company: r.company,
                email: r.email,
                note: r.note,
                place: r.ours ? 'ours' : 'yours',
                visitorTimeZone: visitorZone
            })
        }).then(function (out) {
            var d = out.data;
            if (out.status === 200 && d.ok) {
                taken[r.start.toISOString()] = true;
                r.uid = d.uid;
                r.confirmed = true;
                finish(r, 'booked', d.mailed !== false);
                return;
            }
            if (d.error === 'taken' || d.error === 'past' || d.error === 'slot') {
                // Someone else got there first (or the schedule changed). What the visitor
                // typed stays in the form.
                taken[r.start.toISOString()] = true;
                var gone = d.error === 'past' ? 'That time has passed. Select another time.' : 'That time was just taken. Select another time.';
                return loadTaken().then(function () {
                    if (start(gone)) byId('ces-time-title').focus({ preventScroll: true });
                    live.textContent = gone;
                });
            }
            if (d.error === 'limit') {
                problem('This email address already has ' + d.max + ' meetings booked. To add another, write to ' + config.contactEmail + '.');
            } else if (d.error === 'rate') {
                problem('Too many bookings came from this network in the last hour. Try again later.', true);
            } else if (d.error === 'invalid' && fields[d.field]) {
                // The service is stricter than the check in the page (plain-ASCII addresses only).
                var f = fields[d.field];
                show(f.error, true);
                f.input.setAttribute('aria-invalid', 'true');
                f.input.setAttribute('aria-describedby', f.error.id);
                f.input.focus();
            } else {
                problem('We could not book this time.', true);
            }
        }).catch(function () {
            problem('We could not reach the booking service.', true);
        }).then(function () {
            button.disabled = false;
            button.textContent = submitLabel;
        });
    });

    /* Step 3 */
    var icsText = function (r) {
        var stamp = function (d) { return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); };
        var esc = function (s) { return String(s).replace(/\\/g, '\\\\').replace(/[,;]/g, function (c) { return '\\' + c; }).replace(/\r?\n/g, '\\n'); };
        // RFC 5545: lines longer than 75 octets continue on the next line after a space.
        var fold = function (line) {
            var bytes = function (str) { return unescape(encodeURIComponent(str)).length; };
            var out = [];
            var cur = '';
            Array.from(line).forEach(function (ch) {
                if (bytes(cur + ch) > (out.length ? 74 : 75)) {
                    out.push(cur);
                    cur = '';
                }
                cur += ch;
            });
            out.push(cur);
            return out.join('\r\n ');
        };
        var domain = config.contactEmail.split('@')[1] || 'iruri-labs.com';
        return [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//Iruri Labs//CES 2027//EN',
            'CALSCALE:GREGORIAN',
            'METHOD:PUBLISH',
            'BEGIN:VEVENT',
            'UID:' + (r.uid || 'ces-' + stamp(r.start) + '-' + Math.random().toString(36).slice(2, 10) + '@' + domain),
            'DTSTAMP:' + stamp(new Date()),
            'DTSTART:' + stamp(r.start),
            'DTEND:' + stamp(r.end),
            'SUMMARY:' + esc(booking.host.company + ' at ' + ev.name + (r.confirmed ? '' : ' (requested)')),
            'LOCATION:' + esc(r.place + ', ' + ev.city),
            'DESCRIPTION:' + esc('Meeting with ' + booking.host.name + ', ' + booking.host.title + ', ' + booking.host.company + '. ' +
                (r.confirmed ? '' : 'Requested and waiting for a confirmation email. ') + 'Contact: ' + config.contactEmail),
            'STATUS:' + (r.confirmed ? 'CONFIRMED' : 'TENTATIVE'),
            'END:VEVENT',
            'END:VCALENDAR',
            ''
        ].map(fold).join('\r\n');
    };

    byId('ces-ics').addEventListener('click', function () {
        if (!state.request) return;
        var url = URL.createObjectURL(new Blob([icsText(state.request)], { type: 'text/calendar;charset=utf-8' }));
        var a = document.createElement('a');
        a.href = url;
        a.download = 'iruri-labs-ces-2027-meeting.ics';
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    });

    byId('ces-restart').addEventListener('click', function () {
        state.request = null;
        if (start()) byId('ces-time-title').focus({ preventScroll: true });
        refresh();
    });

    /* Cancelling: the link in the confirmation email is /ces/?cancel=<reference>#book */
    var cancelRef = '';
    try {
        cancelRef = new URLSearchParams(window.location.search).get('cancel') || '';
        // Keep the reference out of the address bar and out of anything the page links to.
        if (cancelRef) window.history.replaceState(null, '', window.location.pathname + '#book');
    } catch (e) { /* older browsers */ }

    var cancelView = function (view, info) {
        var title = byId('ces-cancel-title');
        var text = byId('ces-cancel-text');
        var summary = byId('ces-cancel-summary');
        var yes = byId('ces-cancel-yes');
        var other = byId('ces-cancel-other');
        show(summary, view === 'ask');
        show(yes, view === 'ask');
        show(byId('ces-cancel-error'), false);
        if (view === 'ask') {
            title.textContent = 'Cancel this meeting?';
            text.textContent = 'The time opens up for someone else, and we email you a confirmation.';
            byId('ces-cancel-when').textContent = slotLabel(info) + (sameClock ? '' : ' (' + slotLocalLabel(info) + ')');
            byId('ces-cancel-where').textContent = info.place;
            other.textContent = 'Keep the meeting';
        } else if (view === 'done') {
            title.textContent = 'Your meeting is cancelled';
            text.textContent = 'The time is open again. You can pick another one whenever you like.';
            other.textContent = 'Pick another time';
        } else {
            title.textContent = view === 'past' ? 'This meeting has already started' : 'This link no longer works';
            text.textContent = view === 'past'
                ? 'It can no longer be cancelled here. Write to ' + config.contactEmail + ' if something changed.'
                : 'The meeting may already be cancelled. If not, write to ' + config.contactEmail + '.';
            other.textContent = 'See open times';
        }
        go('cancel', title, title.textContent);
    };

    byId('ces-cancel-other').addEventListener('click', function () {
        if (start()) byId('ces-time-title').focus({ preventScroll: true });
    });
    byId('ces-cancel-yes').addEventListener('click', function () {
        var yes = this;
        var error = byId('ces-cancel-error');
        yes.disabled = true;
        show(error, false);
        call('/cancel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: cancelRef }) }).then(function (out) {
            if (out.data.ok) return loadTaken().then(function () { cancelView('done'); });
            cancelView(out.data.error === 'past' ? 'past' : 'gone');
        }).catch(function () {
            error.textContent = 'We could not reach the booking service. Try again, or write to ' + config.contactEmail + '.';
            show(error, true);
        }).then(function () { yes.disabled = false; });
    });

    /* Start */
    if (!api) {
        start();
        interactive = true;
        return;
    }
    go('wait');
    var ready = loadTaken();
    if (!cancelRef) {
        ready.then(function () {
            start();
            interactive = true;
        });
        return;
    }
    Promise.all([call('/booking?ref=' + encodeURIComponent(cancelRef)).catch(function () { return null; }), ready]).then(function (both) {
        var out = both[0];
        interactive = true; // the visitor came for this step: bring it into view
        if (!out) {
            start('We could not reach the booking service to cancel your meeting. Try the link again in a moment.');
        } else if (!out.data.ok) {
            cancelView('gone');
        } else if (out.data.past) {
            cancelView('past');
        } else {
            cancelView('ask', { start: new Date(out.data.start), end: new Date(out.data.end), place: out.data.place });
        }
    });
})();
