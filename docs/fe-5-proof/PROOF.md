# FE-5 proof — Link rooms and columns

**When:** 2026-12-03  
**Surface:** `http://127.0.0.1:5173` (FE checkout `fe/fe-5-link-rooms-columns`) + local API `:8080`  
**Locale observed:** Indonesian (`Kolom` / `Tautkan kolom` / `Tautkan ruangan`)

## Prove

1. **Room → board sync (no full reload)**  
   Opened Poli A → Kolom, selected Registration + Tester, Simpan.  
   Room row chips showed Registration + Tester.  
   Opened `/journey-board/1` without a hard reload of the app session; Registration column chips included Poli A.  
   Artifacts: `fe5-01-room-link-dialog.png`, `fe5-02-room-row-chips.png`, `fe5-03-column-chips-after-room-link.png`

2. **Column → room sync**  
   Registration → Tautkan ruangan, unchecked Poli A, Simpan.  
   Room list showed Poli A with Tester only (Registration chip gone).  
   Artifact: `fe5-05-room-after-column-unlink.png`

3. **cross_board inline**  
   Saved a replace-set that included Board B column `colb1` for Poli A (board 1).  
   Dialog kept open with inline copy: `Ruangan dan kolom harus berada di papan yang sama.`  
   Artifact: `fe5-06-cross-board-inline.png`

4. **Keyboard**  
   On the open multi-select dialog: Tab moved focus, Space toggled the focused checkbox, Escape closed the dialog. Same `LinkSetDialog` is used on both sides.

## Notes

- Vitest: `journeyPointRoomsCache.test.ts` (2) passed. UI not covered by jsdom.  
- Temporarily moved Vite onto `:5173` because API CORS `WebConfig.Host` only allows that origin.
