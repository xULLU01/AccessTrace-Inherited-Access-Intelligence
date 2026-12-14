# Access behavior test matrix

The test suite covers 20 core behavior patterns plus additional dataset, working-copy API, graph, and validation checks.

| Behavior case | Covered by | Expected behavior |
|---|---|---|
| T01 direct user grant + applicable allow | `test_direct_permission_path` | Policy Compliant, direct path |
| T02 group-based inherited grant | `test_reference_read_is_policy_compliant` | Correct user → group → resource path |
| T03 nested groups | `test_reference_read_is_policy_compliant` | Nested membership path is returned |
| T04 action-specific policies | `test_policy_for_other_action_does_not_apply` | A write deny does not affect read |
| T05 effective access + explicit deny | `test_reference_write_is_explicit_deny_violation` | Potential Violation |
| T06 no permission path | `test_reference_admin_has_no_effective_access_even_with_policy` | No Effective Access |
| T07 access without matching policy | `test_uncovered_effective_access_is_not_default_denied` | No Applicable Policy |
| T08 nonexistent user/resource | `test_unknown_user_is_rejected`, `test_unknown_resource_is_rejected` | Validation error |
| T09 invalid reference / duplicate ID | `test_unknown_permission_resource_is_rejected`, `test_duplicate_entity_id_is_rejected` | Dataset rejected |
| T10 membership removal changes path set | `test_membership_removal_preserves_alternate_path_and_original` | After result recomputed |
| T11 permission removal changes access | `test_permission_removal_changes_access_without_mutating_source` | Access disappears in copy |
| T12 alternate route survives | `test_membership_removal_preserves_alternate_path_and_original` | One route remains effective |
| T13 original data unchanged | Both simulation tests | Source data equals pre-simulation snapshot |
| T14 allow and deny both apply | `test_deny_takes_precedence_when_allow_and_deny_both_apply` | Deny wins |
| T15 no path, policy exists | `test_reference_admin_has_no_effective_access_even_with_policy` | No Effective Access; policy still listed |
| T16 circular membership | `test_cycle_in_nested_groups_is_rejected` | Validation error |
| T17 multiple paths / primary path | `test_sara_has_two_alternate_read_paths` | All paths; shortest deterministic primary |
| T18 read grant does not imply write/admin | Reference read and admin tests | Actions are independent |
| T19 group policy reaches nested member | `test_nested_group_policy_applies_to_member` | Applicable inherited group deny is found |
| T20 inherited access without applicable policy | Alternate-membership simulation and no-policy test | No Applicable Policy, not a violation |
