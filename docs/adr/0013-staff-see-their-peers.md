# 0013: Staff see the staff ranked at or below them

**Status:** accepted · **Date:** 2026-12-05 · Adds a capability to [ADR 0009](0009-staff-roles.md)

## Context

ADR 0009 lets only super admins list staff, because listing came with managing them. But staff
need to know who their peers are: an admin deciding whether to hide someone should know whether
that person is a moderator, and a moderator should know who else is reviewing. Seeing someone's
role isn't acting on them, the same reason any staff member may look up any account.

ADR 0009 keeps permissions fixed in code, so a new capability needs its own decision (as ADR 0011
did for invites).

## Decision

- **A new capability, "see the staff list", for every staff role.** Each person sees the members
  ranked at or below them:

  | Viewer      | Sees                            |
  | ----------- | ------------------------------- |
  | Super admin | everyone, super admins included |
  | Admin       | admins and moderators           |
  | Moderator   | moderators                      |

- **Managing staff doesn't change.** Appointing, changing roles and removing stay super admin only.
- `GET /v1/staff/members` takes the new capability and filters by the viewer's rank. The list
  shows usernames, avatars and roles, nothing more.

## Consequences

- `packages/shared/src/staff.ts` gains `viewStaff` (moderator and up) and the at-or-below rule, so
  the API and the web's Staff tab agree.
- Admins learn who the other admins are, and moderators who the other moderators are. Nobody
  learns about staff ranked above them, so super admins stay as private as before.
- `docs/api.md` updates the endpoint's role. Nothing new is stored or recorded: reading the list
  isn't an action, so it isn't audited, like lookups (ADR 0009).
