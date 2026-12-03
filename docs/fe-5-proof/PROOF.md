# FE-5 proof — Link rooms and columns

**When:** 2026-12-03 (review follow-up)  
**Surface:** `http://127.0.0.1:5173` + local API `:8080`  
**Locale:** Indonesian

## Prove

1. **Room → board sync** — `fe5-01` … `fe5-03`
2. **Column → room sync** — `fe5-05`
3. **cross_board inline** — `fe5-06`
4. **+n chips (4 columns)** — collapsed `fe5-04`, expanded `fe5-07`
5. **Long room name on column chip** — truncated `fe5-08`, full on focus/tap `fe5-09`
6. **Keyboard** — Tab / Space / Esc on shared `LinkSetDialog`

## Notes

- `fe5-04` was a numbering gap in the original pack; nothing was dropped — filled with +n collapsed.
- Screenshots live in this artifacts folder and in the PR comment; `docs/fe-5-proof/` is removed from the branch.
