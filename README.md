# AccessTrace

**Explain how access is inherited. Find paths, compare them with policy, and safely model a change.**

AccessTrace is a local educational prototype for exploring effective access. It models how a person may reach a resource through direct permission grants, group membership, or nested groups; compares those paths with explicit policy rules; visualizes relationships; and tests a proposed membership or grant removal on a copy of the data.

> **Data and scope:** The included records are synthetic. This project does not connect to Active Directory, Microsoft Entra ID, or any production directory or permissions system. Results are demonstrations of the model—not proof of a real security incident, access approval, or policy breach.

## Screenshots

### Overview

![AccessTrace overview](docs/previews/overview.png)

### Complete network — all filters selected

![Full synthetic network with All people, All actions, and All resources selected; 194 entities and 274 connections](docs/previews/full_network_all_selected.png)

All filters are set to **All people**, **All actions**, and **All resources**. The view shows the complete synthetic graph: **194 entities and 274 relationships**. It is intentionally dense; use the focused graph to inspect one access route.

### Network graph and result states

| Focused access path | Compliant graph state | Violation graph state |
|---|---|---|
| ![Focused access graph](docs/previews/focused_access_graph.png) | ![Network with a compliant access highlight](docs/previews/graph_green_mood.png) | ![Network with a modeled violation highlight](docs/previews/graph_red_mood.png) |

| Policy-compliant analysis | Potential-violation analysis | Neutral graph state |
|---|---|---|
| ![Policy-compliant access analysis](docs/previews/glassy_allowed.png) | ![Potential violation result](docs/previews/glassy_denied.png) | ![Neutral network graph](docs/previews/glassy_neutral.png) |

### Other workflows

| Scenario Lab | Inherited-access example |
|---|---|
| ![Scenario Lab](docs/previews/scenario_lab.png) | ![Inherited access scenario](docs/previews/scenario_inherited_overreach.png) |

| Copy-based simulation | Searchable policy catalog | Environment Studio |
|---|---|---|
| ![Before-and-after simulation](docs/previews/simulation.png) | ![Policy catalog](docs/previews/policy_catalog.png) | ![Environment Studio](docs/previews/environment_studio.png) |

## Features

- Builds an action-aware NetworkX graph and traces direct and inherited paths for `read`, `write`, and `admin` requests.
- Evaluates explicit policies separately from permission grants. A policy rule does not create access, and the model has no default-deny rule.
- Classifies requests as `No Effective Access`, `No Applicable Policy`, `Potential Violation`, or `Policy Compliant`.
- Offers an interactive browser interface, searchable policy catalog, dataset explorer, and Cytoscape.js graph visualization.
- Includes guided examples, custom analysis, browser-local model editing, and copy-based before/after simulations.
- Uses locally bundled Cytoscape.js; no CDN, cloud service, API key, or Node.js is needed at runtime.

## Sample data

The bundled sample contains **140 fictional people, 30 groups, 24 resources, 194 memberships, 80 permission grants, and 77 policy rules**.

- `accesstrace/data/sample_data.json` — fictional people, groups, resources, memberships, and grants.
- `accesstrace/data/policies.json` — explicit policy rules, stored separately from grants.
- `tools/build_demo_data.py` — deterministic sample-data builder.

The web editor and simulations work on copies; they do not modify the source JSON files.

## Run on Windows

1. Extract or clone this project into a regular folder.
2. Install Python 3.10 or later.
3. Double-click `run_windows.bat`. On first run it creates a local virtual environment and installs `requirements.txt`.
4. Open **http://127.0.0.1:5000/** in a browser on the same computer.
5. Stop the server with **Ctrl+C** in the terminal.

## Run on macOS or Linux

From the project root:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python -m accesstrace.app
```

Open **http://127.0.0.1:5000/**. Stop with **Ctrl+C**.

## Run tests

With the project environment active, from the project root:

```bash
python -m pytest -q
```

The current suite has **29 tests**. If Node.js is installed, check frontend JavaScript syntax with:

```bash
node --check accesstrace/static/js/app.js
```

## Example scenarios

| Request | Expected result | What it shows |
|---|---|---|
| Ayesha → Source Repository → Write | `Potential Violation` | Nested-group access can reach a grant while an explicit restriction applies. |
| Ali → Department Report → Read | `Policy Compliant` | An inherited route matches an applicable rule. |
| Ayaan → Department Report → Read | `No Applicable Policy` | A grant path exists, but no exact rule applies; there is no default denial. |
| Ali → Department Report → Admin | `No Effective Access` | A rule by itself cannot create a grant path. |

See `docs/demo_guide.md` for a walkthrough and `docs/previews/` for interface screenshots.

## Project structure

```text
accesstrace/       Flask app, access analysis, validation, data, simulation, and UI
  analysis/        Graph construction, access analysis, and validation
  data/            Synthetic sample and policy JSON
  simulation/      Copy-based what-if simulation
  static/          CSS, JavaScript, and bundled Cytoscape.js
  templates/       Flask-served web interface
  app.py           Flask application and JSON API
docs/              API, data model, demo, rulebook, tests, screenshots
requirements.txt   Python dependencies
tests/             Automated test suite
tools/             Synthetic-data builder
```

## Technical documentation

- [`docs/api_reference.md`](docs/api_reference.md) — API entry points and request behavior.
- [`docs/data_model.md`](docs/data_model.md) — record types and relationships.
- [`docs/rulebook.md`](docs/rulebook.md) — policy semantics and decision order.
- [`docs/test_matrix.md`](docs/test_matrix.md) — test coverage overview.
- [`docs/demo_guide.md`](docs/demo_guide.md) — guided walkthrough.

## Limitations and safe use

- Educational prototype only; not a production access auditor or identity-management product.
- All bundled records are fictional. Do not add real personal, company, or access-control data to a public copy.
- The app does not enforce changes on real systems; simulations operate on copies.
- `Potential Violation` describes a modeled policy conflict, not proof of an actual breach.

## Third-party component and license

Cytoscape.js 3.33.1 is bundled locally with its MIT license at `accesstrace/static/vendor/`. This repository does not include a project-wide license; no general reuse permission is implied.
