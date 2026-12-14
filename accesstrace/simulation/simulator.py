"""Non-destructive, copy-based membership and permission removal simulation."""
from __future__ import annotations

from copy import deepcopy

from accesstrace.analysis.access_engine import analyze_access
from accesstrace.analysis.validation import DataValidationError

CHANGE_TARGETS = {
    "remove_membership": ("memberships", "membership_id"),
    "remove_permission": ("permissions", "permission_id"),
}


def simulate_removal(
    data: dict,
    policies_doc: dict | list,
    user_id: str,
    resource_id: str,
    action: str,
    change_type: str,
    record_id: str,
) -> dict:
    if change_type not in CHANGE_TARGETS:
        raise DataValidationError(f"Unsupported change type: {change_type}")
    section, field_name = CHANGE_TARGETS[change_type]
    original_snapshot = deepcopy(data)
    before = analyze_access(data, policies_doc, user_id, resource_id, action)
    simulated_data = deepcopy(data)
    matching = [record for record in simulated_data[section] if record["id"] == record_id]
    if not matching:
        raise DataValidationError(f"Unknown {field_name}: {record_id}")
    target = matching[0]
    names = {
        item["id"]: item["name"]
        for collection in (data["users"], data["groups"], data["resources"])
        for item in collection
    }
    if change_type == "remove_membership":
        member_name = names[target["member_id"]]
        group_name = names[target["group_id"]]
        description = (f"{member_name} is in {group_name}" if target["member_type"] == "user"
                       else f"{member_name} is nested in {group_name}")
    else:
        subject_name = names[target["subject_id"]]
        resource_name = names[target["resource_id"]]
        description = f"{subject_name} has {target['action']} access to {resource_name}"
    simulated_data[section] = [record for record in simulated_data[section] if record["id"] != record_id]
    after = analyze_access(simulated_data, policies_doc, user_id, resource_id, action)
    return {
        "change": {"type": change_type, "record_id": record_id, "target_field": field_name, "description": description},
        "original": before,
        "simulated": after,
        "original_data_unchanged": data == original_snapshot,
    }
