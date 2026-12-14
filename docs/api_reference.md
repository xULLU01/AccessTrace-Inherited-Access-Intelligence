# Local API reference

All routes are served by the local Flask process at `http://127.0.0.1:5000`. By default, the app uses bundled sample JSON; analysis routes can instead accept the validated browser working copy. No route connects to an external directory or writes to bundled sample files.

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/health` | Service status and local-working-copy mode |
| GET | `/api/environment` | Baseline sample entities and explicit policies, for a browser-local working copy |
| POST | `/api/environment/validate` | Validate `{ "environment": {"data": ..., "policies": ...} }`, including references and nested-group cycles; returns counts or HTTP 400 |
| GET | `/api/summary` | Entity/relationship/policy counts |
| GET | `/api/users` | Sample identities |
| GET | `/api/groups` | Sample groups |
| GET | `/api/resources` | Protected sample resources |
| GET | `/api/memberships` | Direct and nested memberships |
| GET | `/api/permissions` | Exact-action permission grants |
| GET | `/api/policies` | Full explicit policy catalog |
| GET or POST | `/api/graph` | Cytoscape nodes and edges; GET supports optional `action=read|write|admin`, `resource_id=R001` filters; POST may include `{ "environment": ... }` |
| POST | `/api/analyze` | Analyze `{ "user_id":"U001", "resource_id":"R001", "action":"write" }` |
| POST | `/api/simulate` | Copy-based membership/permission removal and before/after analysis |

Simulation request example:

```json
{
  "user_id": "U002",
  "resource_id": "R001",
  "action": "read",
  "change_type": "remove_membership",
  "membership_id": "M003"
}
```

Use `change_type: "remove_permission"` with a `permission_id` to simulate a grant removal. Unsupported actions, unknown IDs, malformed bodies, and invalid source records return HTTP 400 in a `validation_error` response with no classification.
