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
        } else if (values[key] !== undefined) {
            el.textContent = values[key];
        }
    });

    // /ces: the header is see-through over the hero picture and solid once the page moves.
    (function nav() {
        var bar = document.querySelector('.ces-nav');
        if (!bar) return;
        var update = function () { bar.classList.toggle('is-stuck', window.scrollY > 24); };
        window.addEventListener('scroll', update, { passive: true });
        update();
    })();

    var promoOn = Date.now() < new Date(config.promo.hideFrom).getTime();

    /* ---------- Home: link that stays once the header and the CES section scroll away ---------- */
    (function chip() {
        var link = document.getElementById('ces-chip');
        var band = document.getElementById('ces');
        if (!link || !band || !promoOn) return;
        var actions = band.querySelector('.ces-band__actions');
        var queued = false;
        // Show it once the header has hidden (main.js: past 50px) unless the section's
        // own buttons are fully on screen.
        var update = function () {
            queued = false;
            var r = actions.getBoundingClientRect();
            var buttonsInView = r.top >= 0 && r.bottom <= window.innerHeight;
            link.hidden = window.scrollY <= 50 || buttonsInView || document.documentElement.classList.contains('ces-card-open');
        };
        document.addEventListener('ces-promo-change', update);
        window.addEventListener('scroll', function () {
            if (queued) return;
            queued = true;
            window.requestAnimationFrame(update);
        }, { passive: true });
        window.addEventListener('resize', update);
        update();
    })();

    /* ---------- Home: first-visit notice (corner card, or a modal if the settings say so) ---------- */
    (function promo() {
        var dialog = document.getElementById('ces-modal');
        if (!dialog || typeof dialog.showModal !== 'function' || !promoOn) return;

        var key = config.promo.storageKey;
        try {
            if (localStorage.getItem(key)) return;
        } catch (e) {
            return; // no storage: we could not keep it to one showing, so skip it
        }

        var asModal = config.promo.style === 'modal';
        var root = document.documentElement;
        var changed = function () { document.dispatchEvent(new Event('ces-promo-change')); };

        var open = function () {
            try {
                localStorage.setItem(key, new Date().toISOString());
            } catch (e) {
                return;
            }
            if (asModal) {
                root.classList.add('ces-modal-open');
                dialog.showModal();
                return;
            }
            // The card does not take the page over: no backdrop, no focus move, the page scrolls.
            dialog.classList.add('ces-modal--card');
            dialog.setAttribute('open', '');
            root.classList.add('ces-card-open');
            fit();
            changed();
        };

        // Where the full card would lie over the hero's headline or text (narrower or
        // shorter windows), use the short form that fits inside the CES section instead.
        var fit = function () {
            if (asModal || !dialog.open) return;
            dialog.classList.remove('ces-modal--compact');
            if (window.matchMedia('(max-width: 1023px)').matches) return; // sheet form
            var c = dialog.getBoundingClientRect();
            var covers = Array.prototype.some.call(document.querySelectorAll('#hero .content h1, #hero .content p'), function (el) {
                var r = el.getBoundingClientRect();
                return r.right > c.left && r.left < c.right && r.bottom > c.top - 16 && r.top < c.bottom;
            });
            dialog.classList.toggle('ces-modal--compact', covers);
        };
        window.addEventListener('resize', fit);

        var close = function () {
            if (!dialog.open) return;
            var hadFocus = !asModal && dialog.contains(document.activeElement);
            dialog.close();
            root.classList.remove('ces-modal-open', 'ces-card-open');
            changed();
            if (!hadFocus) return;
            // Hand keyboard focus to a CES link that is on screen: the header item, the
            // section's button, or the floating link once the header has scrolled away.
            var onScreen = function (el) {
                if (!el || el.hidden) return false;
                var r = el.getBoundingClientRect();
                return r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight;
            };
            var next = [document.querySelector('.links a.nav-ces'), document.querySelector('.ces-band__actions a'), document.getElementById('ces-chip')].filter(onScreen)[0];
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

        window.setTimeout(open, 600);
    })();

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

    // 2. Our booking server: https, or plain http on this machine for a local test.
    var endpoint = String(booking.endpoint || '').replace(/\/+$/, '');
    var useEndpoint = /^https:\/\//.test(endpoint) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(endpoint);
    var stepMs = booking.durationMinutes * 60000;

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

    // Start times (as ISO text) the booking server says are booked. Empty without a server.
    var taken = {};
    var slotKey = function (s) { return s.start.toISOString(); };

    var openSlots = function (day) {
        var now = Date.now();
        return day.slots.filter(function (s) { return s.start.getTime() > now && !taken[slotKey(s)]; });
    };

    // Fetches the booked times. Resolves to true when the list changed; a server that
    // does not answer leaves the list as it was.
    var loadTaken = function () {
        if (!useEndpoint) return Promise.resolve(false);
        var abort = typeof AbortController === 'function' ? new AbortController() : null;
        var timer = window.setTimeout(function () { if (abort) abort.abort(); }, 5000);
        return fetch(endpoint + '/slots', { signal: abort ? abort.signal : undefined, cache: 'no-store' }).then(function (res) {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return res.json();
        }).then(function (body) {
            var next = {};
            (body.taken || []).forEach(function (iso) {
                var d = new Date(iso);
                if (!isNaN(d)) next[d.toISOString()] = true;
            });
            var changed = Object.keys(next).sort().join() !== Object.keys(taken).sort().join();
            taken = next;
            return changed;
        }).catch(function () {
            return false;
        }).then(function (changed) {
            window.clearTimeout(timer);
            return changed;
        });
    };

    state = { day: null, slot: null, lastSlotButton: null, request: null };
    var live = byId('ces-live');
    steps = { time: byId('ces-step-time'), details: byId('ces-step-details'), done: byId('ces-step-done'), closed: byId('ces-step-closed'), loading: byId('ces-step-loading') };

    var go = function (name, focusEl, message) {
        Object.keys(steps).forEach(function (k) { show(steps[k], k === name); });
        if (message) live.textContent = message;
        if (focusEl) focusEl.focus({ preventScroll: true });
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
                refresh();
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

    // Draws step 1 on the day that is showing, or on the first day that still has a time.
    var showTimes = function (focusEl, message) {
        if (!state.day || !openSlots(state.day).length) {
            state.day = days.filter(function (d) { return openSlots(d).length; })[0] || null;
        }
        state.slot = null;
        setPicked(null);
        if (!state.day) {
            go('closed');
            return false;
        }
        renderDays();
        renderSlots();
        go('time', focusEl, message);
        return true;
    };

    start = function () {
        state.day = null;
        show(timeAlert, false);
        return showTimes();
    };

    // Asks the server again and redraws step 1 if someone booked or freed a time meanwhile.
    var refresh = function () {
        loadTaken().then(function (changed) {
            if (!changed || steps.time.hidden) return;
            var hadFocus = steps.time.contains(document.activeElement) && document.activeElement !== timeAlert;
            showTimes(hadFocus ? byId('ces-time-title') : null);
        });
    };
    if (useEndpoint) {
        document.addEventListener('visibilitychange', function () {
            if (document.visibilityState === 'visible' && !steps.time.hidden) refresh();
        });
        window.setInterval(function () {
            if (document.visibilityState === 'visible' && !steps.time.hidden) refresh();
        }, 45000);
    }

    // The time picked was booked by someone else, or is no longer offered.
    var slotGone = function (slot, text) {
        taken[slotKey(slot)] = true;
        return loadTaken().then(function () {
            timeAlert.textContent = text;
            show(timeAlert, true);
            if (!showTimes(timeAlert, text)) show(timeAlert, false);
        });
    };

    /* Step 2 */
    var form = byId('ces-form');
    // company and note are optional and have no check here. They are listed so that a value
    // the booking server refuses (400 with field: 'company' or 'note') is shown on that field.
    var anything = function () { return true; };
    var fields = {
        name: { input: byId('ces-name'), error: byId('ces-name-error'), ok: function (v) { return v.length > 0; } },
        company: { input: byId('ces-company'), error: byId('ces-company-error'), ok: anything },
        email: { input: byId('ces-email'), error: byId('ces-email-error'), ok: function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v); } },
        note: { input: byId('ces-note'), error: byId('ces-note-error'), ok: anything }
    };
    var sendError = byId('ces-send-error');

    byId('ces-form-note').textContent = useEndpoint ? '' : 'This opens your email app with the request filled in.';
    var submitLabel = useEndpoint ? 'Book this time' : 'Request this time';
    byId('ces-submit').textContent = submitLabel;
    if (useEndpoint) byId('ces-restart').textContent = 'Book another time';

    // A page left open during the show can still list a time that has passed.
    var stillOpen = function (slot) {
        if (slot.start.getTime() > Date.now()) return true;
        if (start()) {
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
        showTimes(byId('ces-time-title'), 'Select a time.');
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
            start: state.slot.start,
            end: state.slot.end,
            when: slotLabel(state.slot),
            whenLocal: sameClock ? '' : slotLocalLabel(state.slot),
            extra: text('hp_topic')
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

    // how: 'booked' — the server stored it and mails the confirmation;
    //      'mail' — the mail way; 'mail-fallback' — the mail way because the server did not answer.
    var finish = function (r, how) {
        var viaMail = how !== 'booked';
        r.booked = !viaMail;
        state.request = r;
        var title = byId('ces-done-title');
        if (viaMail) {
            title.textContent = 'Send the email to finish your request';
            byId('ces-done-text').textContent = (how === 'mail-fallback' ? 'Our booking service did not answer, so we put your request in an email instead. ' : '') +
                'Your email app should now be open with everything filled in. Press send, and we will email you a confirmation.';
        } else {
            taken[slotKey(r)] = true;
            title.textContent = 'Your meeting is booked';
            byId('ces-done-text').textContent = 'We sent a confirmation to ' + r.email + '. To change or cancel, reply to that email.';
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

        if (!useEndpoint) {
            finish(r, 'mail');
            window.location.href = mailLink(r);
            return;
        }

        var button = byId('ces-submit');
        button.disabled = true;
        button.textContent = 'Sending…';
        var say = function (before, linkText, href, after) {
            sendError.textContent = before;
            var link = document.createElement('a');
            link.href = href;
            link.textContent = linkText;
            sendError.appendChild(link);
            sendError.appendChild(document.createTextNode(after));
            show(sendError, true);
        };
        var fieldError = function (f) {
            show(f.error, true);
            f.input.setAttribute('aria-invalid', 'true');
            f.input.setAttribute('aria-describedby', f.error.id);
            f.input.focus();
        };
        var abort = typeof AbortController === 'function' ? new AbortController() : null;
        var timer = window.setTimeout(function () { if (abort) abort.abort(); }, 10000);
        fetch(endpoint + '/bookings', {
            method: 'POST',
            signal: abort ? abort.signal : undefined,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                source: 'ces-2027',
                name: r.name,
                company: r.company,
                email: r.email,
                note: r.note,
                place: r.place,
                start: r.start.toISOString(),
                end: r.end.toISOString(),
                when: r.when,
                visitorTimeZone: visitorZone,
                website: r.extra
            })
        }).then(function (res) {
            if (res.status === 201) return finish(r, 'booked');
            return res.json().catch(function () { return {}; }).then(function (body) {
                if (res.status === 409) return slotGone(r, 'Someone just booked that time. Please select another one.');
                if (res.status === 400 && body.error === 'slot_unavailable') return slotGone(r, 'That time is no longer offered. Please select another one.');
                if (res.status === 400 && fields[body.field]) return fieldError(fields[body.field]);
                if (res.status === 422 && body.error === 'email_limit') {
                    return say('This email address already has the most meetings we can hold for one visitor. To add or change one, write to ', config.contactEmail, 'mailto:' + config.contactEmail, '.');
                }
                if (res.status === 429) {
                    return say('Too many requests came from your network just now. Try again in a few minutes, or ', 'send your request by email', mailLink(r), '.');
                }
                throw new Error('HTTP ' + res.status);
            });
        }).catch(function () {
            // No answer, or an answer we cannot act on: go the mail way so nobody is stuck.
            finish(r, 'mail-fallback');
            window.location.href = mailLink(r);
        }).then(function () {
            window.clearTimeout(timer);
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
            'UID:ces-' + stamp(r.start) + '-' + Math.random().toString(36).slice(2, 10) + '@' + domain,
            'DTSTAMP:' + stamp(new Date()),
            'DTSTART:' + stamp(r.start),
            'DTEND:' + stamp(r.end),
            'SUMMARY:' + esc(booking.host.company + ' at ' + ev.name + (r.booked ? '' : ' (requested)')),
            'LOCATION:' + esc(r.place + ', ' + ev.city),
            'DESCRIPTION:' + esc('Meeting with ' + booking.host.name + ', ' + booking.host.title + ', ' + booking.host.company +
                (r.booked ? '. To change or cancel, write to ' : '. Requested and waiting for a confirmation email. Contact: ') + config.contactEmail),
            'STATUS:' + (r.booked ? 'CONFIRMED' : 'TENTATIVE'),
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
    });

    if (!useEndpoint) {
        start();
        return;
    }
    // With a booking server: learn which times are booked before any time is offered.
    var loadingNote = window.setTimeout(function () { go('loading'); }, 400);
    loadTaken().then(function () {
        window.clearTimeout(loadingNote);
        start();
    });
})();
