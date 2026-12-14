# AccessTrace data model

## Collections

`sample_data.json` contains `users`, `groups`, `resources`, `memberships`, and `permissions`. `policies.json` stores a top-level `policies` array separately so intent can be reviewed independently from assigned grants.

| Entity | Required fields | Meaning |
|---|---|---|
| User | `id`, `name` | Fictional identity. Optional `department`, `title`, and `record_type` are display metadata. |
| Group | `id`, `name` | Permission-bearing collection; groups may contain users or other groups. |
| Resource | `id`, `name` | Protected sample item; optional department and sensitivity are labels only. |
| Membership | `id`, `member_type`, `member_id`, `group_id` | A user or nested group is a member of `group_id`. A nested group edge points from child to containing parent. |
| Permission | `id`, `subject_type`, `subject_id`, `resource_id`, `action` | An exact-action grant. Grants never encode deny. |
| Policy | `id`, `subject_type`, `subject_id`, `resource_id`, `action`, `effect`, `description` | Explicit intent for a user/group, one resource, and one action; `effect` is `allow` or `deny`. Optional `category` organizes the catalog. |

## Access path semantics

A request path starts at a user, follows zero or more membership edges in the child-to-parent direction, follows one permission edge with the exact requested action, and ends at the selected resource. Direct user grants are represented as user → resource. Group membership by itself never grants access. Read, write, and admin are independent actions. Membership cycles are rejected.

The graph is a NetworkX `MultiDiGraph`. Each membership and permission edge keeps its own record ID. This is important when a user/group has multiple relationship types or when separate actions connect the same subject and resource.

## Validation

The loader verifies collection shapes, unique entity and relationship identifiers, known references, supported member/subject types, allowed actions, policy effects, duplicate grants, required descriptions, and acyclic nested-group membership. Invalid data/request raises `DataValidationError`; Flask returns HTTP 400 with an error object and no classification.
