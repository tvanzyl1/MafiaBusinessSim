# 19 — Local saves and compatibility

Browser localStorage, multiple local profile slots, automatic saves, manual save, JSON export/import, validation, backup/recovery and migrations. No real login, cloud sync or encryption claims. Storage origin/browser specific; private mode/quota/clearing can lose data. Export encouraged, especially before upgrades. Namespace keys by application/project to avoid collisions across GitHub Pages apps on same origin.

Envelope example (illustrative, not valid complete state):

```json
{
  "format": "neon-syndicate-save",
  "schemaVersion": 1,
  "contentVersion": "1",
  "gameVersion": "0.1.0",
  "buildId": "example-commit",
  "profileId": "profile-001",
  "profileName": "Player",
  "createdAt": "2026-12-04T08:00:00Z",
  "updatedAt": "2026-12-04T09:00:00Z",
  "revision": 5,
  "clock": { "lastCreditedWallMs": 1796374800000, "remainderMs": 0 },
  "gameState": { "exampleOnly": true }
}
```

Actual schema includes RNG/version, scheduler, simulation time, all domain collections, reservations, pending events, difficulty/rate and ledger. Keep one authority for revision/clock or validate duplicated fields. Version envelope separate from app build; migration sequential pure vN→vN+1, validate before/after, preserve original raw backup. Unknown newer versions reject with message; do not downgrade. Content ID migration explicit. No silent reset or auto-overwrite invalid source. Keep historic fixtures for all released versions.

## Commit/recovery

Single authoritative key per slot containing complete envelope, atomic localStorage setItem (not multi-key atomic). Validate/serialize draft, acquire exclusive writer, check revision, retain previous valid backup, write new primary, read/validate verification where appropriate, publish state only after commit. Profile index is derived/recoverable metadata; primary is authority. Handle exceptions and crash between backup/index/primary writes; backup failure must be reported and safe policy chosen (prefer block rather than replace only valid save). Startup chooses valid primary; if invalid, offer validated backup recovery with user confirmation; preserve corrupt data for export if possible. Bound backup count, journal/history and save size with measured quota headroom. Never delete other profiles to free quota automatically. Autosave after successful commands and periodic clock checkpoints; retry/export on error. Manual delete confirms and handles backups explicitly.

## Writer coordination

Prefer Web Locks (feature detect) with per-profile exclusive lock held while writable; secondary tab read-only with takeover after release. Use storage/BroadcastChannel notifications as optional refresh, not proof of exclusivity. For unsupported Web Locks, conservative fallback: do not claim a localStorage lease guarantees atomic locking; use tested browser-supported transactional coordination (e.g. IndexedDB lock record with fenced ownership, if chosen/documented) or restrict writable mode with clear warning/block on unsupported environments. Do not rely on naive read-then-write lock. Protect revision; imports into new slots by default avoid conflicts. Test stale tabs, lock release, blocked writer, multiple profiles, suspension and crash. No unverified cross-tab safety claims. M02 must document actual browser compatibility and fallback.

## Import/export

Read bounded file (proposed max 5 MiB configurable), parse as data, reject unknown format/version, invalid numeric/ID/reference/size/range/ownership/reservation state, unexpected dangerous keys; no eval or HTML insertion. Migrate a copy, validate entire state, show preview (name, day, version, difficulty), confirm import into fresh slot or explicit replacement with backup. Failed import leaves local slots untouched. Export current committed envelope as downloadable JSON with safe filename. Import wall anchor resets to now, no catch-up since export; show policy. Treat edited valid saves as allowed; reject structurally invalid ones. No anti-cheat. Test roundtrip, old/new versions, corrupted JSON, prototype pollution strings, quota, storage unavailable, backup and update preservation.
