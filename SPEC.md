# Perisai: product spec for the demo app

Perisai is a working name. The real brand, logo and colours belong to the operator and must be easy to swap (see "Branding" below).

## 1. What this is

A demo-ready system for a premium driver and security service in Kuala Lumpur, Malaysia. The operator already runs the business with a vetted community of trained security personnel. Clients usually provide their own car.

The system has three apps that share one live backend:

1. **Perisai** (client mobile app, iOS and Android): book a service, meet the assigned driver or officer, follow the trip live, pay the invoice.
2. **Perisai Ops** (web dashboard on a laptop): see every job, assign crew, handle SOS alerts, see revenue, read the access log.
3. **Perisai Crew** (crew mobile app, iOS and Android, a separate app): receive jobs, do the car handover, check in, share location, press SOS.

Goal of this version: a convincing demo of a mature system, shown to the business owner before any partnership deal. It runs on sample data only. It must not be used with real clients until there is a deal and a production security review.

The four strong points the demo must make obvious:

1. A community of security professionals with a good reputation.
2. An app that makes booking easy.
3. Live tracking that makes clients feel safe.
4. For the owner: every job, every crew member and all the money in one place.

## 2. Services

Exactly three services, ordered by security level:

| Service | What the client gets | Client-facing crew title |
|---|---|---|
| Private driver | Our trained driver drives the client's own car | Driver |
| Secure escort | A driver plus security officer(s) guard a journey and what it carries (valuables, remote site visits). Ends at the destination. | Security officer |
| Close protection | A licensed security officer stays by a person's side wherever they are (car, event, building), possibly for several days | Security officer |

Rule of thumb: escort guards the route, protection guards the person.

Inside the app the internal term for all personnel is **crew**. Never use the words military, army, soldier or ex-military anywhere in the product. Describe people by licence, training and years of experience.

## 3. Booking model

A booking is built from four generic choices. Never hard-code occasions such as "shopping" or "school run" as categories.

### 3.1 Service
Private driver, Secure escort, Close protection.

### 3.2 How the client needs us (booking mode)

| Mode | Meaning | Pricing | Scheduling effect |
|---|---|---|---|
| By the hour | A block of time. The crew waits at every stop. | Hourly rate x hours, with a minimum and overtime | Crew calendar is blocked for the whole window |
| Single trip | One route, A to B | Flat price per trip | Crew is released after drop-off and can take another job |
| Repeat | A schedule that repeats (e.g. every weekday 06:45 and 13:30) | Monthly plan | Creates a series of jobs; same crew preferred; each occurrence can be cancelled on its own (e.g. school holiday) |

Every price includes the crew member's own travel to the client's car. Rates are configurable in ops settings; the seeded rates are samples only.

### 3.3 Who is riding

| Rider | Rules the system applies automatically |
|---|---|
| Me | Crew waits at every stop |
| Someone else | Booker and passenger are different people. Store passenger name and contact. Crew contacts the guest directly and meets them with a name sign. |
| Children | Same crew member every time. Female officer on request. Children's names and school are visible only to the assigned crew member. |

The client sees one helper line under the choice explaining what will happen.

### 3.4 Note (optional)
Free text, e.g. "errands and a family lunch". Ops can add internal tags for reporting. Tags are never shown to the client.

## 4. Assignment

- The system and ops choose the crew member. The client never picks from a list, and there is no public list of available crew.
- Match score uses: qualification for the service level, language, dress code, distance, rest hours since the last shift, and rider rules (same crew for children, female officer if asked).
- Ops sees the top 3 matches with a match % and one line of reasons, and assigns with one click.
- Close protection is always assigned by ops.
- The client may mark a crew member as "preferred". Ops tries to honour it.

## 5. Crew profile shown to the client

Shown only after the booking is confirmed, and only to that client:

- First name and initial, photo or initials
- Role title (e.g. "Licensed security driver")
- A 2 to 3 sentence bio written and checked by the company, about work style only (no family, address or service history)
- Years in security work, years with the company
- Certifications and languages as badges (e.g. KDN vetted, First aid certified, Malay, English)

No star ratings on the profile. The client rates each finished trip (Trip complete screen); ratings are used internally for quality.

Any number shown (years, certifications) must come from real data in production.

## 6. Data protection (this is a selling point, make it real even in the demo)

- Role-based access: client, ops, crew. Enforce on the server, not only in the UI.
- Crew can only open jobs assigned to them. Attempts to open other jobs are blocked and logged.
- The full route and addresses unlock for crew 2 hours before the job starts. Before that they see only the pickup area.
- Client names can be hidden behind a code (e.g. "VIP-07") for sensitive jobs.
- Phone numbers are masked both ways; calls go through the app (in the demo: show a masked number and a Call button).
- Access log: every view of an address, download of an invoice, export, and every blocked attempt.
- Malaysia's PDPA applies in production. The demo uses sample data only.

## 7. Screens

Design reference: the `design/` folder (see its README). Dark navy and brass for phone apps, light ops dashboard with a navy sidebar.

### Perisai: client mobile app
1. **Book**: service cards (3), booking mode (by the hour, single trip, repeat), who is riding (me, someone else, children) with helper line, details (when, route, note), estimate, request button, licence line with placeholder.
2. **Meet your driver**: confirmed badge, crew profile (section 5), privacy line, "View my trip".
3. **Live trip**: map with route and live position, status and ETA, crew card, Call, Message, Share trip (share a read-only live link with family), timeline (handover photos, pickup, stops), Emergency button.
4. **Trip complete**: car return report (4 photos, fuel, distance, keys handed time), invoice with lines (e.g. hours x rate, parking with receipts), Download PDF, Pay (FPX, mocked), rate the trip, save as preferred driver, book again.

### Perisai Ops: web dashboard (laptop, responsive)
- Sidebar: Today, Bookings, Crew, Clients, Invoices and payroll, Reports, Security and audit.
- SOS banner with location, Open live location, Call crew, Acknowledge and send backup.
- KPIs: active jobs, crew on duty, waiting for crew, revenue today.
- Live map of crew (on a job, SOS, available).
- "Needs crew" panel with top 3 matches and Assign.
- Jobs table for the day: time, service with mode, client (hidden where needed), crew, status.
- Client data protection panel and access log.

### Perisai Crew: crew mobile app
1. **Job card**: on/off duty toggle, service, mode, time, client (first name), dress code, vehicle, pay for this job, locked route card until T-2h, checklist (arrive 15 min early, car handover photos, check in), SOS button.
2. **Car handover**: 6 photos (front, rear, left, right, dashboard, keys), time and GPS stamp, odometer, fuel, existing marks; continue only when all photos are taken; photos are shared with the client.

## 8. Live behaviour the demo must show

1. Client books on a phone; the booking appears on the dashboard within a few seconds.
2. Ops assigns; the crew phone gets a push notification and the job appears in the crew app; the client sees "Meet your driver".
3. Crew does the handover photos; the client's timeline updates.
4. The crew app shares the phone's location, also in the background, or a route simulator moves the marker for the demo; the client and ops maps move.
5. Crew presses SOS; the dashboard shows the red banner with location; ops acknowledges; the crew sees "backup on the way".
6. Trip ends; invoice is generated and appears for the client.

## 9. Branding

One config file holds: company name, logo, colours, licence number text, currency, rates. The UI language is English; keep all strings ready for a Malay translation later.

## 10. Out of scope for the demo

Real payments, real calls or SMS, real KDN or insurance integration, production hardening and PDPA review, publishing to the App Store and Google Play (the demo uses internal builds or Expo Go).

## 11. Open business questions (not for the code, but they decide the real product)

- Jobs per month and per service; number of crew, full-time or freelance.
- KDN licence status and insurance for driving a client's car.
- Partnership terms, ownership of the code, who maintains the system.
