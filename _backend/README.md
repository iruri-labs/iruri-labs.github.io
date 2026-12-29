# CES meeting booking service

The small service behind the booking form on `/ces/`. GitHub Pages only serves files, so the parts that need a server live here: which times are taken, booking one, and the emails.

It is one AWS Lambda function behind a public function URL and one DynamoDB table, created as the CloudFormation stack `iruri-ces-booking` in `ap-northeast-2`. Emails go out through Amazon SES. It has no dependencies to install.

## What it does

| Request | Result |
| --- | --- |
| `GET /slots` | The start times that are booked or blocked. |
| `POST /book` | Books a time. Two people asking for the same time: the first gets it, the second is told it is gone. |
| `GET /booking?ref=…` | Looks up one booking from the link in its email. |
| `POST /cancel` | Cancels it and opens the time again. |

A booking sends two emails:

- to the visitor: a confirmation with a calendar invitation (accept / decline in Gmail, Outlook, Apple Mail) and a link to cancel;
- to the team (`HOST_NOTIFY`): who booked, their note, an `.ics` file to add to a calendar, and the same cancel link. Replying to it writes to the visitor.

Cancelling sends both sides a cancellation that removes the calendar entry.

The messages share one layout, written in `src/core.mjs` as tables with inline styles because mail apps ignore most other CSS. The confirmation to the visitor carries `src/banner.jpg` inside the message, so the picture shows without a "display images" click. It is a JPEG, unlike the site's WebP pictures, because Outlook on Windows does not draw WebP.

Limits: one email address can hold 3 upcoming meetings, and one network address can book 30 times an hour. Booking rows are deleted automatically 60 days after the last show day. Logs keep ids and times, not names or addresses.

## Settings

The meeting days, hours, length, and host come from `../ces-config.js`; `deploy.sh` reads that file, so there is one place to change them.

The sender and the team addresses are in `.env`, which git ignores. Copy `.env.example` to start.

- `MAIL_FROM_ADDRESS` must be a verified SES identity in the region. The cancel link and the invitation name this address as the organiser, and replies from visitors arrive there.
- `HOST_NOTIFY` is who on the team hears about each booking.

## Deploy

Needs the AWS CLI logged in to the account, and Node 20 or newer.

```sh
./deploy.sh
```

Run it the first time, and again after changing `ces-config.js` (days, hours, host), `.env`, or anything in this folder. It prints the service address. Put that address in `booking.api` in `ces-config.js`, without a trailing slash; the page then uses the service.

To take the service out of use, empty `booking.api`: the form goes back to opening the visitor's mail app.

## During the show

Times are on the show-floor clock (Las Vegas).

```sh
node admin.mjs list                                        # every booking and block
node admin.mjs block "2027-01-07 13:00" "2027-01-07 14:00" # close a range
node admin.mjs block "2027-01-08 11:15" --note "press"     # close one time
node admin.mjs unblock "2027-01-07 13:00" "2027-01-07 14:00"
node admin.mjs cancel "2027-01-07 10:15"                   # cancels and emails the visitor
node admin.mjs cancel "2027-01-07 10:15" --quiet           # cancels without an email
```

These go straight to the function with your AWS login. Nothing on the public address can run them.

## Working on it

```sh
node --test test.mjs     # the rules, the emails, the calendar files
node dev-server.mjs      # the service on http://localhost:8787, in memory, no email sent
```

`src/core.mjs` holds all the behaviour and does not import AWS. `src/index.mjs` connects it to DynamoDB and SES.

## Remove

```sh
aws cloudformation delete-stack --region ap-northeast-2 --stack-name iruri-ces-booking
```

This deletes the function, its address, the table with all bookings, and the logs. Empty `booking.api` in `ces-config.js` first.

## Things to know

- The function URL is public and its address is in this public repository. It accepts only valid meeting times and well-formed input, and the limits above bound misuse. If junk bookings ever appear, `admin.mjs cancel … --quiet` removes them, and Cloudflare Turnstile on the form is the next step.
- Sending from a single verified address works, but mail signed for the whole domain is less likely to land in spam. Verifying `iruri-labs.com` in SES (three DKIM records in DNS) and setting `SES_IDENTITY=iruri-labs.com` does that.
- The browser may only call the service from the origins in `ALLOWED_ORIGINS` (the site, and `localhost:5500` / `localhost:8000` for previews).
