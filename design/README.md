# Design reference

- `screens-client-app.png`: the four client phone screens, left to right: Book (Main), Meet your driver (Konfirmasi), Live trip (Lacak), Trip complete (Selesai).
- `screens-ops-dashboard-and-crew-app.png`: the ops dashboard, then the two crew phone screens: Job card (Tugas) and Car handover (SerahTerima).
- `source/*.dc.html`: the mockup source for each screen. They use a design-tool runtime, so they do not open on their own, but every colour, size, spacing value and piece of copy is in the inline styles. The logic block at the bottom of each file shows the sample data and the interactive states.

Grey labels and background in the PNGs are not part of the design.

Where the ops dashboard and crew screens say "officer" (e.g. "Officers", "Needs an officer"), use "crew" as SPEC.md section 2 says. Client screens keep "driver" or "security officer".
