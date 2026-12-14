# AccessTrace rulebook

This is the project-wide rule reference. The live Policy Rules page lists all 43 sample policy records; this document defines how they are interpreted.

## Permission model

1. A permission is a grant to a user or group for exactly one resource and exactly one action: `read`, `write`, or `admin`.
2. Actions never imply one another. `read` does not imply `write`; `admin` does not imply either.
3. A user can reach a group by direct or nested memberships. A group grant is inherited by every reachable member under this prototype's declared nesting model.
4. Direct user permissions are valid zero-membership paths.
5. Memberships do not grant resource access by themselves; a matching permission edge is required.
6. Every valid path is returned. The primary path is the shortest; ties are resolved by lexicographic node sequence and permission ID.

## Policy matching and precedence

A policy applies only if resource and action exactly match, and its subject is the selected user or a group that user reaches through memberships. Policy scope does not broaden to another resource/action. Policies express intended access; they do not create a permission grant.

If effective access exists and one or more applicable deny policies exist, the outcome is `Potential Violation`, even when allow policies also apply. Deny takes precedence over allow. A potential violation means a modeled policy conflict, not proof of a breach.

## Classification order

1. Invalid request or invalid dataset → HTTP 400; no classification.
2. No valid exact-action permission path → `No Effective Access`, regardless of any applicable policy.
3. Valid access path, but no applicable explicit policy → `No Applicable Policy` (no default-deny).
4. Valid access path and at least one applicable deny → `Potential Violation`.
5. Valid access path, at least one applicable allow, and no deny → `Policy Compliant`.

## Simulation rule

Only `remove_membership` and `remove_permission` are supported. The simulator snapshots the supplied data (sample baseline or browser working copy), deep-copies it, removes exactly one record from that copy, validates and analyzes the copy, and reports before/after. It confirms the input object is unchanged; no file is written.
