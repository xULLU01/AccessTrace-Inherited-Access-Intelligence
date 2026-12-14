"""NetworkX-backed access-path and explicit-policy evaluation."""
from __future__ import annotations

import networkx as nx

from accesstrace.analysis.validation import DataValidationError, validate_dataset


def policy_records(policies_doc: dict | list) -> list[dict]:
    return policies_doc.get("policies", []) if isinstance(policies_doc, dict) else policies_doc


def build_access_graph(data: dict) -> nx.MultiDiGraph:
    """Build a directed multigraph; edge IDs preserve parallel grants and memberships."""
    graph = nx.MultiDiGraph()
    for section, kind in (("users", "user"), ("groups", "group"), ("resources", "resource")):
        for record in data[section]:
            graph.add_node(record["id"], label=record["name"], type=kind, **{
                key: value for key, value in record.items() if key not in {"id", "name"}
            })
    for membership in data["memberships"]:
        graph.add_edge(
            membership["member_id"], membership["group_id"], key=membership["id"],
            id=membership["id"], type="membership", member_type=membership["member_type"],
            label="member of",
        )
    for permission in data["permissions"]:
        graph.add_edge(
            permission["subject_id"], permission["resource_id"], key=permission["id"],
            id=permission["id"], type="permission", subject_type=permission["subject_type"],
            action=permission["action"], label=permission["action"],
        )
    return graph


def _membership_index(data: dict) -> tuple[nx.DiGraph, dict[tuple[str, str], str]]:
    graph = nx.DiGraph()
    membership_id_by_pair = {}
    for user in data["users"]:
        graph.add_node(user["id"], type="user")
    for group in data["groups"]:
        graph.add_node(group["id"], type="group")
    for membership in data["memberships"]:
        pair = (membership["member_id"], membership["group_id"])
        graph.add_edge(*pair)
        membership_id_by_pair[pair] = membership["id"]
    return graph, membership_id_by_pair


def analyze_access(
    data: dict,
    policies_doc: dict | list,
    user_id: str,
    resource_id: str,
    action: str,
) -> dict:
    validate_dataset(data, policies_doc)
    if action not in {"read", "write", "admin"}:
        raise DataValidationError(f"Unsupported action: {action}")
    users = {item["id"] for item in data["users"]}
    resources = {item["id"] for item in data["resources"]}
    if user_id not in users:
        raise DataValidationError(f"Unknown user_id: {user_id}")
    if resource_id not in resources:
        raise DataValidationError(f"Unknown resource_id: {resource_id}")

    membership_graph, membership_ids = _membership_index(data)
    reachable_groups = nx.descendants(membership_graph, user_id) & {
        group["id"] for group in data["groups"]
    }
    accessible_subjects = {user_id, *reachable_groups}
    path_details = []

    for permission in data["permissions"]:
        if permission["resource_id"] != resource_id or permission["action"] != action:
            continue
        subject_id = permission["subject_id"]
        if subject_id not in accessible_subjects:
            continue
        if permission["subject_type"] == "user":
            candidate_membership_paths = [[user_id]] if subject_id == user_id else []
        else:
            candidate_membership_paths = list(nx.all_simple_paths(membership_graph, user_id, subject_id))
        for membership_path in candidate_membership_paths:
            nodes = membership_path + [resource_id]
            member_ids = [
                membership_ids[(left, right)]
                for left, right in zip(membership_path, membership_path[1:])
            ]
            path_details.append({
                "nodes": nodes,
                "membership_ids": member_ids,
                "permission_id": permission["id"],
            })

    unique_paths = {}
    for detail in path_details:
        key = (tuple(detail["nodes"]), detail["permission_id"])
        unique_paths[key] = detail
    path_details = sorted(
        unique_paths.values(),
        key=lambda detail: (len(detail["nodes"]), tuple(detail["nodes"]), detail["permission_id"]),
    )
    all_paths = [detail["nodes"] for detail in path_details]

    applicable = []
    for policy in policy_records(policies_doc):
        if policy["resource_id"] != resource_id or policy["action"] != action:
            continue
        if policy["subject_type"] == "user" and policy["subject_id"] == user_id:
            applicable.append(policy)
        elif policy["subject_type"] == "group" and policy["subject_id"] in reachable_groups:
            applicable.append(policy)
    applicable.sort(key=lambda policy: policy["id"])

    effective_access = bool(all_paths)
    has_deny = any(policy["effect"] == "deny" for policy in applicable)
    has_allow = any(policy["effect"] == "allow" for policy in applicable)
    if not effective_access:
        classification = "No Effective Access"
        explanation = "No valid permission path grants the requested action. Applicable policies do not create access."
    elif not applicable:
        classification = "No Applicable Policy"
        explanation = "Effective access exists, but no explicit policy covers this user, resource, and action. The model has no default-deny rule."
    elif has_deny:
        classification = "Potential Violation"
        deny_descriptions = "; ".join(policy["description"] for policy in applicable if policy["effect"] == "deny")
        explanation = f"Effective access conflicts with this explicit restriction: {deny_descriptions}. Deny takes precedence over allow. This is a modeled policy conflict, not proof of a real-world breach."
    elif has_allow:
        classification = "Policy Compliant"
        explanation = "Effective access exists and at least one applicable allow policy applies; no applicable deny policy was found."
    else:  # Defensive: a validated policy always has allow/deny effect.
        classification = "No Applicable Policy"
        explanation = "No applicable policy could classify this request."

    return {
        "user_id": user_id,
        "resource_id": resource_id,
        "action": action,
        "effective_access": effective_access,
        "classification": classification,
        "path": all_paths[0] if all_paths else [],
        "all_paths": all_paths,
        "path_details": path_details,
        "applicable_policies": applicable,
        "applicable_policy_ids": [policy["id"] for policy in applicable],
        "reachable_group_ids": sorted(reachable_groups),
        "explanation": explanation,
    }
