"""Local-only Flask application for the AccessTrace access-governance workbench."""
from __future__ import annotations

import json
from pathlib import Path

from flask import Flask, jsonify, render_template, request

from accesstrace.analysis.access_engine import analyze_access, build_access_graph, policy_records
from accesstrace.analysis.validation import DataValidationError, validate_dataset
from accesstrace.simulation.simulator import simulate_removal

app = Flask(__name__)
DATA_DIR = Path(__file__).resolve().parent / "data"


def load_environment() -> tuple[dict, dict]:
    try:
        with (DATA_DIR / "sample_data.json").open(encoding="utf-8") as file:
            data = json.load(file)
        with (DATA_DIR / "policies.json").open(encoding="utf-8") as file:
            policies = json.load(file)
    except (OSError, json.JSONDecodeError) as error:
        raise DataValidationError(f"Could not load sample data or policies: {error}") from error
    validate_dataset(data, policies)
    return data, policies


def environment_from_body(body: dict) -> tuple[dict, dict]:
    """Validate and use a browser working copy without writing any source files."""
    if "environment" not in body:
        return load_environment()
    environment = body["environment"]
    if not isinstance(environment, dict):
        raise DataValidationError("Environment must contain data and policies objects.")
    data, policies = environment.get("data"), environment.get("policies")
    validate_dataset(data, policies)
    return data, policies


def environment_summary(data: dict, policies: dict | list) -> dict:
    return {
        "users": len(data["users"]), "groups": len(data["groups"]),
        "resources": len(data["resources"]), "memberships": len(data["memberships"]),
        "permissions": len(data["permissions"]), "policies": len(policy_records(policies)),
    }


@app.errorhandler(DataValidationError)
def handle_validation_error(error):
    return jsonify({"error": "validation_error", "message": str(error)}), 400


@app.errorhandler(404)
def handle_not_found(_error):
    return jsonify({"error": "not_found", "message": "API route or page not found."}), 404


@app.get("/")
def home():
    return render_template("index.html")


@app.get("/api/health")
def health():
    load_environment()
    return jsonify({"service": "AccessTrace", "status": "ok", "mode": "local-working-copy"})


@app.get("/api/environment")
def environment():
    data, policies = load_environment()
    return jsonify({"data": data, "policies": policies})


@app.post("/api/environment/validate")
def validate_working_environment():
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        raise DataValidationError("Request body must be a JSON object.")
    data, policies = environment_from_body(body)
    graph = build_access_graph(data)
    return jsonify({"valid": True, "summary": environment_summary(data, policies),
                    "graph": {"nodes": graph.number_of_nodes(), "edges": graph.number_of_edges()}})


@app.get("/api/summary")
def summary():
    data, policies = load_environment()
    return jsonify(environment_summary(data, policies))


@app.get("/api/users")
def users():
    data, _ = load_environment()
    return jsonify(data["users"])


@app.get("/api/groups")
def groups():
    data, _ = load_environment()
    return jsonify(data["groups"])


@app.get("/api/resources")
def resources():
    data, _ = load_environment()
    return jsonify(data["resources"])


@app.get("/api/memberships")
def memberships():
    data, _ = load_environment()
    return jsonify(data["memberships"])


@app.get("/api/permissions")
def permissions():
    data, _ = load_environment()
    return jsonify(data["permissions"])


@app.get("/api/policies")
def policies():
    _, policy_doc = load_environment()
    return jsonify(policy_records(policy_doc))


@app.get("/api/graph")
@app.post("/api/graph")
def graph():
    if request.method == "POST":
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            raise DataValidationError("Request body must be a JSON object.")
        data, _ = environment_from_body(body)
        action = body.get("action", "all")
        resource_id = body.get("resource_id")
    else:
        data, _ = load_environment()
        action = request.args.get("action", "all")
        resource_id = request.args.get("resource_id")
    graph_data = build_access_graph(data)
    if action not in {"all", "read", "write", "admin"}:
        raise DataValidationError(f"Unsupported graph action filter: {action}")
    resource_ids = {item["id"] for item in data["resources"]}
    if resource_id and resource_id not in resource_ids:
        raise DataValidationError(f"Unknown resource_id: {resource_id}")

    nodes = [
        {"data": {"id": node_id, **attributes}}
        for node_id, attributes in sorted(graph_data.nodes(data=True))
    ]
    node_map = {node["data"]["id"]: node["data"] for node in nodes}
    edges = []
    for source, target, edge_id, attributes in graph_data.edges(keys=True, data=True):
        if attributes["type"] == "permission":
            if action != "all" and attributes["action"] != action:
                continue
            if resource_id and target != resource_id:
                continue
        edges.append({"data": {
            "id": edge_id, "source": source, "target": target,
            **attributes,
            "source_type": node_map[source]["type"],
            "target_type": node_map[target]["type"],
        }})
    return jsonify({"nodes": nodes, "edges": edges, "counts": {
        "nodes": len(nodes), "edges": len(edges), "action": action,
        "resource_id": resource_id,
    }})


@app.post("/api/analyze")
def analyze_request():
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        raise DataValidationError("Request body must be a JSON object.")
    required = ("user_id", "resource_id", "action")
    missing = [field for field in required if not body.get(field)]
    if missing:
        raise DataValidationError("Missing required field(s): " + ", ".join(missing))
    data, policies_doc = environment_from_body(body)
    return jsonify(analyze_access(data, policies_doc, body["user_id"], body["resource_id"], body["action"]))


@app.post("/api/simulate")
def simulate_request():
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        raise DataValidationError("Request body must be a JSON object.")
    required = ("user_id", "resource_id", "action", "change_type")
    missing = [field for field in required if not body.get(field)]
    if missing:
        raise DataValidationError("Missing required field(s): " + ", ".join(missing))
    targets = {"remove_membership": "membership_id", "remove_permission": "permission_id"}
    target_field = targets.get(body["change_type"])
    if target_field is None:
        raise DataValidationError(f"Unsupported change type: {body['change_type']}")
    if not body.get(target_field):
        raise DataValidationError(f"Missing required field: {target_field}")
    data, policies_doc = environment_from_body(body)
    result = simulate_removal(
        data, policies_doc, body["user_id"], body["resource_id"], body["action"],
        body["change_type"], body[target_field],
    )
    return jsonify(result)


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
