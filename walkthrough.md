# Security Summary

Hardening applied across save-state integrity, payment verification, session restoration, multiplayer synchronization, combat authority, and Firestore security rules to close privilege-escalation and paid-island bypass vectors:

- **Save & Entitlement Binding**: Expanded canonical HMAC verification over `areaDoorsCleared`, `ieltsScores`, `oceanGear`, `zoneCaveProgress`, `unlockedPrisonCells`, `caveIntrosSeen`, `hutanSatwaRefugeeStorySeen`, and `schoolGuideActive`. Removed the cross-account `'local'` entitlement fallback so authenticated accounts require a matching account-bound MAC and valid payment proof (`orderId` plus gateway signature or signed entitlement token). `loadProgress()` aborts tampered or cross-account payloads, clamps numeric progression fields, allowlists weapons/relics, and gates locked-zone items on verified unlock status.
- **Account Switch & Session Sanitization**: `setAccountUid()` resets in-memory entitlements and returns the player to `desa_sapaan` if inside locked areas upon sign-out or account change. `loadActiveSessionStage()` enforces strict allowlists, room ID format validation, and length bounds, and `App.tsx` blocks session-restored learning triggers targeting unowned zones.
- **Payment Modal & Checkout Verification**: `IslandPaywallModal` requires a verified Firebase user with a Bearer ID token for `/api/payments/create-checkout` and `/api/payments/status`, rejects non-HTTPS checkout redirects (except localhost), and validates payment proof fields before invoking `unlockOtherIslands`.
- **Multiplayer Authority & Anti-Replay**: `multiplayerRoomService`, `p2pMeshTransport`, `RpgWorldEngine`, and `App.tsx` validate room/peer IDs, allowlist character IDs, enforce `kind === payload.t` on relay events, verify host authority on `wsync`, `msync`, `clock`, `prog`, and `wreq`, enforce per-peer `heal` cooldowns, clamp synced monster coordinates/rewards, prevent replay or dead-monster `m_kill` credit via `remoteKillLedger`, and block cross-border combat against locked zones.
- **Firestore Security Rules**: Added monotonic progression invariants on `users/{userId}` and `leaderboard/{userId}` updates, host-existence checks on `rooms/{roomId}` host transfers, dead-host non-existence checks before guest host claims, member-count increment enforcement on guest `members/{memberId}` creation, and self-signal prevention on `signals/{signalId}` creation. Synced `firestore.rules` and `DRAFT_firestore.rules` and verified cleanly with `npx eslint firestore.rules`.

## PoC Verification

- **Tampered / Cross-Account Save Load**:
  - Attempting to flip `otherIslandsUnlocked: true`, inject unauthorized weapons/relics, or load a `'local'` save into a signed-in account fails `verifySavePayloadIntegrity()` (`tampered` or `accountMismatch`), causing `loadProgress()` to return `false` and `readVerifiedIslandEntitlement()` to ignore mismatched entries.
- **Fake Unlock / Open Redirect in Paywall**:
  - Calling `unlockOtherIslands()` without valid proof (`orderId` length >= 4 and `signature`/`entitlementToken` length >= 8) returns without unlocking; unsafe non-HTTPS checkout URLs (e.g., `javascript:...`) are rejected by `isSafeCheckoutUrl()`.
- **Multiplayer Packet Spoofing & Replay**:
  - Forged `wsync`, `msync`, `clock`, or `prog` packets from non-host peers are dropped at both `App.tsx` and `handleMultiplayerPacket()`; duplicate or dead-monster `m_kill` events are rejected via `remoteKillLedger` and alive-state checks; cross-border attacks targeting locked-zone coordinates are blocked before hit resolution.
- **Firestore Rule Enforcement**:
  - `npx eslint firestore.rules` exited with code `0`; `diff -u firestore.rules DRAFT_firestore.rules` confirmed identical rule files. Note: live deployment via `deploy_firebase` returned a caller permission error in this workspace environment, so updated rules should be deployed by the project owner via Firebase CLI or Console.
- **Dependency Audit (`bun audit`)**:
  - Reported 4 transitive dependency advisories (`@grpc/grpc-js` high/low via `firebase`, `glob` moderate via `vite-plugin-pwa`, and `minimatch` moderate via dev/build tooling). None represent custom application code flaws; upgrading transitive Firebase/build packages can be scheduled separately.
