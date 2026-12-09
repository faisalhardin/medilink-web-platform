# FE-8 flag-off ARIA snapshot (head 00deb9e)

URL: http://127.0.0.1:5174/institution?tab=rooms
Flag: VITE_ROOM_CLINICAL_SWITCH=false
Captured: 2026-12-09

Assertions from Runtime.evaluate + a11y snapshot:
- Folder tabs: Institution Profile, Rooms only (no SATUSEHAT)
- No clinical switch copy; switchCount for clinical = 0 (only Show archived checkbox)
- No Go to SATUSEHAT / managed on SATUSEHAT link
- No sync badges (Not created / Synced / Failed / Pending as badge)
- Rooms list loaded: Poli A, Ruangan Pemeriksaan Gigi Spesialis Ortodonti Panjang
- Per-row actions: Columns, Rename, Archive

Compact interactive snapshot excerpt:
- combobox Filter by board
- checkbox Show archived
- button Add room
- listitem Poli A … Columns Rename Archive
- listitem Ruangan Pemeriksaan Gigi … Columns Rename Archive
