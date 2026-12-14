"""Structural validation for AccessTrace's controlled sample environment."""
from __future__ import annotations

import networkx as nx

SUPPORTED_ACTIONS = {"read", "write", "admin"}
ENTITY_SECTIONS = ("users", "groups", "resources")


class DataValidationError(ValueError):
    """Raised when an API request or sample dataset is invalid."""


def _require_records(container: dict, section: str) -> list[dict]:
    records = container.get(section)
    if not isinstance(records, list):
        raise DataValidationError(f"Dataset section '{section}' must be a list.")
    if any(not isinstance(record, dict) for record in records):
        raise DataValidationError(f"Every record in '{section}' must be an object.")
    return records


def _unique_ids(records: list[dict], section: str, seen: set[str]) -> None:
    local: set[str] = set()
    for index, record in enumerate(records):
        record_id = record.get("id")
        if not isinstance(record_id, str) or not record_id.strip():
            raise DataValidationError(f"{section}[{index}] requires a non-empty string id.")
        if record_id in local or record_id in seen:
            raise DataValidationError(f"Duplicate id '{record_id}' in {section} or another entity section.")
        local.add(record_id)
        seen.add(record_id)


def validate_dataset(data: dict, policies_doc: dict | list | None = None) -> None:
    if not isinstance(data, dict):
        raise DataValidationError("Dataset must be a JSON object.")

    records = {section: _require_records(data, section) for section in (
        "users", "groups", "resources", "memberships", "permissions"
    )}
    seen_entities: set[str] = set()
    for section in ENTITY_SECTIONS:
        _unique_ids(records[section], section, seen_entities)
        for index, record in enumerate(records[section]):
            if not isinstance(record.get("name"), str) or not record["name"].strip():
                raise DataValidationError(f"{section}[{index}] requires a non-empty name.")

    users = {item["id"] for item in records["users"]}
    groups = {item["id"] for item in records["groups"]}
    resources = {item["id"] for item in records["resources"]}
    membership_ids: set[str] = set()
    membership_pairs: set[tuple[str, str]] = set()
    group_graph = nx.DiGraph()
    group_graph.add_nodes_from(groups)

    for index, item in enumerate(records["memberships"]):
        record_id = item.get("id")
        if not isinstance(record_id, str) or not record_id.strip() or record_id in membership_ids:
            raise DataValidationError(f"memberships[{index}] requires a unique non-empty id.")
        if record_id in seen_entities:
            raise DataValidationError(f"Duplicate id '{record_id}' across graph records.")
        membership_ids.add(record_id)
        seen_entities.add(record_id)
        member_type = item.get("member_type")
        member_id = item.get("member_id")
        group_id = item.get("group_id")
        if not isinstance(group_id, str) or group_id not in groups:
            raise DataValidationError(f"Membership {record_id} references unknown group_id '{group_id}'.")
        valid_members = users if member_type == "user" else groups if member_type == "group" else None
        if valid_members is None:
            raise DataValidationError(f"Membership {record_id} has unsupported member_type '{member_type}'.")
        if not isinstance(member_id, str) or member_id not in valid_members:
            raise DataValidationError(f"Membership {record_id} references unknown {member_type} '{member_id}'.")
        pair = (member_id, group_id)
        if pair in membership_pairs:
            raise DataValidationError(f"Duplicate membership relationship {member_id} -> {group_id}.")
        membership_pairs.add(pair)
        if member_type == "group":
            group_graph.add_edge(member_id, group_id)

    if not nx.is_directed_acyclic_graph(group_graph):
        raise DataValidationError("Nested group memberships contain a cycle.")

    permission_ids: set[str] = set()
    permission_keys: set[tuple[str, str, str, str]] = set()
    for index, item in enumerate(records["permissions"]):
        record_id = item.get("id")
        if not isinstance(record_id, str) or not record_id.strip() or record_id in permission_ids:
            raise DataValidationError(f"permissions[{index}] requires a unique non-empty id.")
        if record_id in seen_entities:
            raise DataValidationError(f"Duplicate id '{record_id}' across graph records.")
        permission_ids.add(record_id)
        seen_entities.add(record_id)
        subject_type = item.get("subject_type")
        subject_id = item.get("subject_id")
        valid_subjects = users if subject_type == "user" else groups if subject_type == "group" else None
        if valid_subjects is None or not isinstance(subject_id, str) or subject_id not in valid_subjects:
            raise DataValidationError(f"Permission {record_id} references an invalid subject.")
        resource_id = item.get("resource_id")
        if not isinstance(resource_id, str) or resource_id not in resources:
            raise DataValidationError(f"Permission {record_id} references unknown resource_id '{resource_id}'.")
        action = item.get("action")
        if not isinstance(action, str) or action not in SUPPORTED_ACTIONS:
            raise DataValidationError(f"Permission {record_id} has unsupported action '{action}'.")
        key = (subject_type, subject_id, item["resource_id"], item["action"])
        if key in permission_keys:
            raise DataValidationError(f"Duplicate permission grant for {subject_id}, {item['resource_id']}, {item['action']}.")
        permission_keys.add(key)

    if policies_doc is None:
        return
    policies = policies_doc.get("policies") if isinstance(policies_doc, dict) else policies_doc
    if not isinstance(policies, list):
        raise DataValidationError("Policies must be a list or an object containing a 'policies' list.")
    policy_ids: set[str] = set()
    for index, item in enumerate(policies):
        if not isinstance(item, dict):
            raise DataValidationError(f"policies[{index}] must be an object.")
        policy_id = item.get("id")
        if not isinstance(policy_id, str) or not policy_id.strip() or policy_id in policy_ids:
            raise DataValidationError(f"policies[{index}] requires a unique non-empty id.")
        if policy_id in seen_entities:
            raise DataValidationError(f"Duplicate id '{policy_id}' across dataset and policy records.")
        policy_ids.add(policy_id)
        seen_entities.add(policy_id)
        subject_type = item.get("subject_type")
        subject_id = item.get("subject_id")
        valid_subjects = users if subject_type == "user" else groups if subject_type == "group" else None
        if valid_subjects is None or not isinstance(subject_id, str) or subject_id not in valid_subjects:
            raise DataValidationError(f"Policy {policy_id} references an invalid subject.")
        resource_id = item.get("resource_id")
        if not isinstance(resource_id, str) or resource_id not in resources:
            raise DataValidationError(f"Policy {policy_id} references unknown resource_id '{resource_id}'.")
        action = item.get("action")
        if not isinstance(action, str) or action not in SUPPORTED_ACTIONS:
            raise DataValidationError(f"Policy {policy_id} has unsupported action '{action}'.")
        effect = item.get("effect")
        if not isinstance(effect, str) or effect not in {"allow", "deny"}:
            raise DataValidationError(f"Policy {policy_id} effect must be 'allow' or 'deny'.")
        if not isinstance(item.get("description"), str) or not item["description"].strip():
            raise DataValidationError(f"Policy {policy_id} requires a description.")
