# Space Pizza Worldwide Leaderboard — Security Spec (Phase 0)

## Data Invariants
1. All `/highscores/{scoreId}` documents are strictly append-only and immutable (`update` and `delete` are permanently denied).
2. Document IDs must pass `isValidId(scoreId)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars) to prevent ID poisoning.
3. Incoming payloads must contain strictly the exact 6 required keys (`initials`, `score`, `deliveries`, `shiftShort`, `rankTitle`, `createdAt`) — zero ghost/shadow fields permitted.
4. `initials` must match `^[A-Z0-9]{1,8}$` (length 1 to 8).
5. `score` must be an integer in `[1, 250000]` and `deliveries` must be an integer in `[0, 500]`.
6. `shiftShort` (`1..24` chars) and `rankTitle` (`1..40` chars) are strictly length-bounded strings.
7. `createdAt` must equal `request.time` (server timestamp enforcement).
8. `list` queries are bounded by `request.query.limit <= 100` and `resource.data.score > 0` to block full-collection scraping / Denial-of-Wallet reads.
9. No PII (email, phone, address, IP) is stored anywhere in Firestore.

## Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. **Ghost/Shadow Field Injection**: Valid payload + `isAdmin: true`.
2. **Invalid Initials Length**: `initials: "WAYTOOLONGNAME"` (exceeds 8 chars) or `""` (empty).
3. **Invalid Initials Characters**: `initials: "<$>"` (fails `^[A-Z0-9]{1,8}$`).
4. **Negative / Zero Score**: `score: 0` or `score: -500`.
5. **Unbounded Score Overflow**: `score: 999999999` (exceeds `250000`).
6. **Float / String Score Poisoning**: `score: "9999"` or `score: 123.45`.
7. **Unbounded Deliveries**: `deliveries: 99999` or `deliveries: -1`.
8. **1MB String DoW Attack**: `rankTitle: "A".repeat(100000)`.
9. **Client-Spoofed Timestamp**: `createdAt: Timestamp.fromMillis(0)` (fails `== request.time`).
10. **ID Poisoning**: Document ID with 200+ chars or illegal characters (`../admin`).
11. **Tampering / Update Attempt**: Updating an existing highscore's `score` or `initials`.
12. **Unbounded Scrape Query / Delete Attempt**: `getDocs(collection(db, 'highscores'))` without `limit <= 100` or `where('score', '>', 0)`, or attempting `deleteDoc`.
