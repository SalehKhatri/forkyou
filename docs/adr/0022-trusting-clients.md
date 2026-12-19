# 0022: Trusting what clients send

**Status:** accepted · **Date:** 2026-12-19 · **Area:** ingestion · Merges ADR 0002 and ADR 0004

## Context

Editor extensions upload coding sessions to `POST /v1/sessions`. The extensions are open source and
run on users' machines, so the server can't trust anything they hold or compute. ForkYou 1.x tried
two defences that failed: an HMAC signature made with a secret compiled into the extension, and a
per-batch check that a batch's total time didn't exceed the time since the last sync. The secret
was extractable by anyone, and its signing caused a production outage when the server's
re-serialised JSON had a different key order. The batch check depended on "last synced" state in
Redis, rejected whole batches, and didn't stop replays of old time.

## Decisions

1. **No request signing or other proof of which client is calling.** Clients authenticate with a
   per-user API key over HTTPS. The server never relies on a secret shipped in a client.
2. **The server judges what is claimed, not which program sent it.** Plausibility rules hold no
   matter who sends the request (the extension, a script or `curl`).
3. **A user's sessions never overlap.** Each session is a time interval; one that overlaps a stored
   session (`overlaps_existing`) or an earlier one in the same batch (`overlaps_in_batch`) is
   rejected. Edges may touch by up to 2 s.
4. **Sessions must fall in a recent, real time window.** A session ending more than 60 s in the
   future (`future_start`) or starting more than 7 days ago (`too_old`) is rejected. Limits live in
   `LIMITS` (`packages/shared/src/constants.ts`).
5. **Sessions are 1 s to 15 min, at most 500 per request.** The shared schema enforces this, so a
   batch breaking it gets a `400`. Extensions split longer stretches into back-to-back pieces.
6. **Ingestion holds a per-user advisory lock.** `ingestSessions` takes it for the whole
   transaction, so two concurrent batches can't both pass the overlap check.
7. **Duplicates are recognised by id before any other check.** A retried session counts as a
   duplicate, never as rejected or double-counted. Ids are global: an id another user already
   stored is also reported as a duplicate.
8. **Rejections are reported per session, with a reason.** The rest of the batch is still stored.
   Clients drop every id the server returns (accepted, duplicate or rejected) instead of retrying
   (`docs/extensions.md`).

## Why

- A signature made with a public secret proves nothing: anyone can copy the secret into a script.
  VS Code offers no way for a server to verify which extension is calling. Even a genuine
  extension can be kept busy by a macro, so proving the client wouldn't prove the time.
- Dropping signing keeps clients and server simpler, and auth can't break on serialisation details.
- Non-overlap bounds what any account can claim: recorded time over any window can't exceed
  wall-clock time, whatever the client sends. It needs no server-side sync state.
- Accepted cost: anyone with their own API key can post arbitrary sessions for themselves, up to
  about 24 hours a day. Moderation handles the rest: staff can hide an account from the
  leaderboard ([ADR 0024](0024-moderation-and-staff.md)). `docs/tracking.md` lists what each rule
  stops and what it doesn't.
- Two editors open at once: the second editor's overlapping sessions are rejected, so time is
  counted once. This is intended, not a bug.
- Retries are free, and per-session rejections mean one bad session never blocks the rest of an
  offline queue.
