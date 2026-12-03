# FE-6 prove

Goal: every board move records destination room (0 clear / 1 auto / >1 picker), with cancel and failed save restoring the card.

## Automated

- Vitest: `npx vitest --run roomMoveDecision apiErrors.servicePoint` → 26 passed
- Playwright board drive: `frontend/fe6-prove.mjs` (copy kept as `prove.mjs` here)
  - Board: Nindy Dental Care (`/journey-board/1`)
  - Columns: Registration (2 rooms), Tester (1), FE5 Extra Col (0)
  - Visit `#8`

## Results (from prove.log)

| Step | Result |
| --- | --- |
| Drag → 0-room (FE5 Extra Col) | `journey_point_id=diKfk1QQ`, `service_point_id=0` |
| Drag → 1-room (Tester) | auto `service_point_id=1` |
| Drag → Registration + Cancel | stayed on Tester |
| Drag → Registration + Simpan | PATCH 200, landed on Registration with `service_point_id` |
| Mock `room_not_in_column` | picker reopened |
| Abort PATCH on 0-room drag | card stayed on source column |

## Screenshots

- `fe6-01-board.png`
- `fe6-02-zero-room-cleared.png`
- `fe6-03-one-room-auto.png`
- `fe6-04-picker-open.png`
- `fe6-05-picker-cancel-snapback.png`
- `fe6-06-picker-save.png`
- `fe6-07-room-not-in-column.png`
- `fe6-08-blocked-save-snapback.png`
