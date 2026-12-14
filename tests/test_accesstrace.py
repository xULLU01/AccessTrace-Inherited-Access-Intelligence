from __future__ import annotations

import json
from copy import deepcopy
from pathlib import Path

import pytest

from accesstrace.analysis.access_engine import analyze_access, build_access_graph
from accesstrace.analysis.validation import DataValidationError, validate_dataset
from accesstrace.app import app, load_environment
from accesstrace.simulation.simulator import simulate_removal


ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "accesstrace" / "data"


@pytest.fixture(scope="module")
def environment():
    data = json.loads((DATA / "sample_data.json").read_text(encoding="utf-8"))
    policies = json.loads((DATA / "policies.json").read_text(encoding="utf-8"))
    return data, policies


def test_dataset_is_large_and_valid(environment):
    data, policies = environment
    validate_dataset(data, policies)
    assert len(data["users"]) == 140
    assert len(data["groups"]) == 30
    assert len(data["resources"]) == 24
    assert len(data["memberships"]) == 194
    assert len(data["permissions"]) == 80
    assert len(policies["policies"]) == 77


def test_reference_read_is_policy_compliant(environment):
    data, policies = environment
    result = analyze_access(data, policies, "U001", "R001", "read")
    assert result["classification"] == "Policy Compliant"
    assert result["path"] == ["U001", "G001", "G002", "R001"]
    assert result["applicable_policy_ids"] == ["POL001"]


def test_reference_write_is_explicit_deny_violation(environment):
    data, policies = environment
    result = analyze_access(data, policies, "U001", "R001", "write")
    assert result["classification"] == "Potential Violation"
    assert "POL002" in result["applicable_policy_ids"]
    assert result["effective_access"] is True


def test_reference_admin_has_no_effective_access_even_with_policy(environment):
    data, policies = environment
    result = analyze_access(data, policies, "U001", "R001", "admin")
    assert result["classification"] == "No Effective Access"
    assert result["applicable_policy_ids"] == ["POL017"]


def test_sara_has_two_alternate_read_paths(environment):
    data, policies = environment
    result = analyze_access(data, policies, "U002", "R001", "read")
    assert result["classification"] == "Policy Compliant"
    assert len(result["all_paths"]) == 2


def test_uncovered_effective_access_is_not_default_denied(environment):
    data, policies = environment
    result = analyze_access(data, policies, "U003", "R001", "read")
    assert result["effective_access"] is True
    assert result["classification"] == "No Applicable Policy"
    assert result["applicable_policies"] == []


def test_direct_permission_path(environment):
    data, policies = environment
    result = analyze_access(data, policies, "U003", "R002", "read")
    assert result["classification"] == "Policy Compliant"
    assert result["path"] == ["U003", "R002"]


def test_nested_group_policy_applies_to_member(environment):
    data, policies = environment
    result = analyze_access(data, policies, "U010", "R005", "write")
    assert result["effective_access"] is True
    assert result["classification"] == "Potential Violation"
    assert "POL011" in result["applicable_policy_ids"]
    assert "G010" in result["reachable_group_ids"]


def test_interns_inherit_sensitive_write_through_parent_group(environment):
    data, policies = environment
    result = analyze_access(data, policies, "U010", "R005", "write")
    assert result["effective_access"] is True
    assert result["classification"] == "Potential Violation"
    assert result["path"] == ["U010", "G010", "G006", "R005"]
    assert {"G010", "G006"}.issubset(set(result["reachable_group_ids"]))


def test_new_graduate_research_scenario_is_explicitly_restricted(environment):
    data, policies = environment
    result = analyze_access(data, policies, "U101", "R020", "write")
    assert result["classification"] == "Potential Violation"
    assert result["effective_access"] is True
    assert result["path"] == ["U101", "G025", "R020"]


def test_deny_takes_precedence_when_allow_and_deny_both_apply(environment):
    data, policies = environment
    result = analyze_access(data, policies, "U006", "R005", "write")
    assert result["classification"] == "Potential Violation"
    assert "POL007" in result["applicable_policy_ids"]
    assert "POL021" in result["applicable_policy_ids"]


def test_policy_for_other_action_does_not_apply(environment):
    data, policies = environment
    result = analyze_access(data, policies, "U001", "R001", "read")
    assert "POL002" not in result["applicable_policy_ids"]
    assert result["classification"] == "Policy Compliant"


def test_policy_for_other_resource_does_not_apply(environment):
    data, policies = environment
    result = analyze_access(data, policies, "U001", "R001", "write")
    assert all(policy["resource_id"] == "R001" for policy in result["applicable_policies"])


def test_unsupported_action_is_rejected(environment):
    data, policies = environment
    with pytest.raises(DataValidationError, match="Unsupported action"):
        analyze_access(data, policies, "U001", "R001", "execute")


def test_unknown_user_is_rejected(environment):
    data, policies = environment
    with pytest.raises(DataValidationError, match="Unknown user_id"):
        analyze_access(data, policies, "U999", "R001", "read")


def test_unknown_resource_is_rejected(environment):
    data, policies = environment
    with pytest.raises(DataValidationError, match="Unknown resource_id"):
        analyze_access(data, policies, "U001", "R999", "read")


def test_cycle_in_nested_groups_is_rejected(environment):
    data, policies = environment
    invalid = deepcopy(data)
    invalid["memberships"].append({"id": "M999", "member_type": "group", "member_id": "G002", "group_id": "G001"})
    with pytest.raises(DataValidationError, match="cycle"):
        validate_dataset(invalid, policies)


def test_unknown_permission_resource_is_rejected(environment):
    data, policies = environment
    invalid = deepcopy(data)
    invalid["permissions"][0]["resource_id"] = "R999"
    with pytest.raises(DataValidationError, match="unknown resource_id"):
        validate_dataset(invalid, policies)


def test_duplicate_entity_id_is_rejected(environment):
    data, policies = environment
    invalid = deepcopy(data)
    invalid["groups"][0]["id"] = invalid["users"][0]["id"]
    with pytest.raises(DataValidationError, match="Duplicate id"):
        validate_dataset(invalid, policies)


def test_membership_removal_preserves_alternate_path_and_original(environment):
    data, policies = environment
    original = deepcopy(data)
    result = simulate_removal(data, policies, "U002", "R001", "read", "remove_membership", "M003")
    assert result["original"]["classification"] == "Policy Compliant"
    assert result["simulated"]["classification"] == "No Applicable Policy"
    assert result["simulated"]["effective_access"] is True
    assert len(result["simulated"]["all_paths"]) == 1
    assert result["original_data_unchanged"] is True
    assert data == original


def test_permission_removal_changes_access_without_mutating_source(environment):
    data, policies = environment
    original = deepcopy(data)
    result = simulate_removal(data, policies, "U001", "R001", "write", "remove_permission", "P002")
    assert result["original"]["classification"] == "Potential Violation"
    assert result["simulated"]["classification"] == "No Effective Access"
    assert result["original_data_unchanged"] is True
    assert data == original


def test_simulation_rejects_unknown_record(environment):
    data, policies = environment
    with pytest.raises(DataValidationError, match="Unknown membership_id"):
        simulate_removal(data, policies, "U001", "R001", "read", "remove_membership", "M999")


def test_networkx_graph_preserves_action_edges(environment):
    data, _ = environment
    graph = build_access_graph(data)
    assert graph.number_of_nodes() == len(data["users"]) + len(data["groups"]) + len(data["resources"])
    edge_types = {attributes["type"] for _, _, _, attributes in graph.edges(keys=True, data=True)}
    assert edge_types == {"membership", "permission"}
    assert graph.has_edge("G002", "R001", key="P001")
    assert graph.has_edge("G002", "R001", key="P002")
    assert graph["G002"]["R001"]["P001"]["action"] == "read"
    assert graph["G002"]["R001"]["P002"]["action"] == "write"


def test_api_dashboard_and_graph_load():
    client = app.test_client()
    assert client.get("/").status_code == 200
    assert client.get("/api/health").get_json()["status"] == "ok"
    graph = client.get("/api/graph").get_json()
    assert graph["counts"]["nodes"] == 194
    assert graph["counts"]["edges"] == 274
    assert client.get("/api/policies").status_code == 200


def test_browser_working_copy_can_add_path_without_mutating_baseline():
    client = app.test_client()
    environment = client.get("/api/environment").get_json()
    data, policy_doc = environment["data"], environment["policies"]
    data["users"].append({"id":"U900","name":"Morgan Lee","department":"Research","title":"Reviewer"})
    data["groups"].append({"id":"G031","name":"Workspace Reviewers","department":"Research"})
    data["resources"].append({"id":"R025","name":"Workspace Notes","department":"Research","sensitivity":"Internal"})
    data["memberships"].append({"id":"M195","member_type":"user","member_id":"U900","group_id":"G031"})
    data["permissions"].append({"id":"P081","subject_type":"group","subject_id":"G031","resource_id":"R025","action":"read"})
    policy_doc["policies"].append({"id":"POL078","subject_type":"group","subject_id":"G031","resource_id":"R025","action":"read","effect":"allow","description":"Workspace Reviewers may read Workspace Notes"})
    validated = client.post("/api/environment/validate", json={"environment":environment})
    assert validated.status_code == 200
    assert validated.get_json()["summary"] == {"users":141,"groups":31,"resources":25,"memberships":195,"permissions":81,"policies":78}
    result = client.post("/api/analyze", json={"user_id":"U900","resource_id":"R025","action":"read","environment":environment}).get_json()
    assert result["classification"] == "Policy Compliant"
    assert result["path"] == ["U900","G031","R025"]
    graph = client.post("/api/graph", json={"environment":environment}).get_json()
    assert graph["counts"]["nodes"] == 197
    assert client.get("/api/summary").get_json()["users"] == 140


def test_working_copy_validation_rejects_nested_cycles():
    client = app.test_client()
    environment = client.get("/api/environment").get_json()
    environment["data"]["memberships"].append({"id":"M900","member_type":"group","member_id":"G002","group_id":"G001"})
    response = client.post("/api/environment/validate", json={"environment":environment})
    assert response.status_code == 400
    assert "cycle" in response.get_json()["message"].lower()


def test_api_rejects_invalid_request_with_400():
    client = app.test_client()
    response = client.post("/api/analyze", json={})
    assert response.status_code == 400
    assert response.get_json()["error"] == "validation_error"
    assert "classification" not in response.get_json()


def test_api_graph_action_filter():
    client = app.test_client()
    graph = client.get("/api/graph?action=write").get_json()
    permission_actions = {edge["data"]["action"] for edge in graph["edges"] if edge["data"]["type"] == "permission"}
    assert permission_actions == {"write"}


def test_load_environment_reports_expected_counts():
    data, policies = load_environment()
    assert len(data["users"]) == 140
    assert len(policy_records_for_test(policies)) == 77


def policy_records_for_test(doc):
    return doc["policies"]
