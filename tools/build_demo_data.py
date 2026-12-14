"""Deterministically generate the large, synthetic AccessTrace sample dataset."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "accesstrace" / "data"

FIRST_NAMES = [
    "Ali", "Sara", "Ayaan", "Hira", "Hamza", "Mariam", "Zain", "Noor", "Usman", "Ayesha",
    "Bilal", "Fatima", "Daniyal", "Iqra", "Saad", "Laiba", "Omar", "Sana", "Rayan", "Mehak",
    "Ahmad", "Zoya", "Hassan", "Anaya", "Talha", "Eman", "Shahzaib", "Mina", "Yusuf", "Areeba",
    "Ibrahim", "Kiran", "Arham", "Mahnoor", "Taha", "Rida", "Farhan", "Amna", "Sameer", "Hafsa",
    "Kashif", "Alina", "Rehan", "Nimra", "Dawood", "Sehr", "Musa", "Sadia", "Fahad", "Mishal",
    "Adil", "Bisma", "Danish", "Eshal", "Feroz", "Gul", "Hammad", "Imaan", "Javeria", "Kamran",
    "Laraib", "Muneeb", "Naila", "Owais", "Parisa", "Qasim", "Rameez", "Saba", "Taimoor", "Uzma",
    "Waleed", "Yasmin", "Zubair", "Afnan", "Bushra", "Dua", "Ehtisham", "Fariha", "Gohar", "Hania",
    "Irfan", "Junaid", "Komal", "Lubna", "Mansoor", "Noreen", "Osman", "Parvez", "Qurat", "Rafay",
    "Samar", "Tania", "Umar", "Wajeeha", "Yumna", "Zeeshan", "Aqsa", "Babar", "Fizza", "Haris",
    "Noman", "Saira", "Adeel", "Zunaira", "Moiz", "Nida", "Rizwan", "Aiman", "Shayan", "Ruqayya",
    "Saima", "Jibran", "Anum", "Fahim", "Madiha", "Rauf", "Zarmeen", "Waqas", "Arooba", "Sarmad",
    "Aqeel", "Huma", "Asad", "Maham", "Ilyas", "Rimsha", "Naveed", "Sania", "Azlan", "Esha",
    "Sohail", "Maryam", "Tariq", "Zimal", "Raza", "Nashra", "Faisal", "Areej", "Kamil", "Nawal",
]
GROUPS = [
    ("G001", "Students", "Academic"),
    ("G002", "Department Members", "Academic"),
    ("G003", "Audit Reviewers", "Governance"),
    ("G004", "Finance Analysts", "Finance"),
    ("G005", "Finance Approvers", "Finance"),
    ("G006", "Engineering", "Technology"),
    ("G007", "Engineering Leads", "Technology"),
    ("G008", "Human Resources", "People"),
    ("G009", "Executives", "Leadership"),
    ("G010", "Interns", "People"),
    ("G011", "Data Science", "Technology"),
    ("G012", "Compliance Reviewers", "Governance"),
    ("G013", "Support Operations", "Operations"),
    ("G014", "Security Operations", "Security"),
    ("G015", "Legal Services", "Legal"),
    ("G016", "Product Management", "Product"),
    ("G017", "Data Governance", "Governance"),
    ("G018", "Customer Success", "Operations"),
    ("G019", "Procurement", "Operations"),
    ("G020", "Privacy Office", "Governance"),
    ("G021", "Risk Management", "Security"),
    ("G022", "Quality Assurance", "Technology"),
    ("G023", "Communications", "Corporate Affairs"),
    ("G024", "Cloud Operations", "Technology"),
    ("G025", "Graduate Researchers", "Academic"),
    ("G026", "Student Assistants", "Academic"),
    ("G027", "Data Protection", "Governance"),
    ("G028", "Contract Review", "Legal"),
    ("G029", "Incident Responders", "Security"),
    ("G030", "Communications Approvers", "Corporate Affairs"),
]
RESOURCES = [
    ("R001", "Department Report", "Academic", "Internal"),
    ("R002", "Employee Roster", "People", "Confidential"),
    ("R003", "Budget Forecast", "Finance", "Confidential"),
    ("R004", "Payroll Ledger", "Finance", "Restricted"),
    ("R005", "Source Repository", "Technology", "Internal"),
    ("R006", "Incident Archive", "Security", "Restricted"),
    ("R007", "Customer Export", "Operations", "Restricted"),
    ("R008", "Research Dataset", "Academic", "Confidential"),
    ("R009", "Policy Manual", "Governance", "Internal"),
    ("R010", "Access Review Register", "Governance", "Confidential"),
    ("R011", "Vendor Contracts", "Operations", "Confidential"),
    ("R012", "Security Event Logs", "Security", "Restricted"),
    ("R013", "Supplier Orders", "Operations", "Confidential"),
    ("R014", "Legal Case Files", "Legal", "Restricted"),
    ("R015", "Product Roadmap", "Product", "Confidential"),
    ("R016", "Customer Support Cases", "Operations", "Confidential"),
    ("R017", "Privacy Requests", "Governance", "Restricted"),
    ("R018", "Public Communications Plan", "Corporate Affairs", "Internal"),
    ("R019", "Admissions Records", "Academic", "Restricted"),
    ("R020", "Grant Proposals", "Academic", "Confidential"),
    ("R021", "Hiring Pipeline", "People", "Confidential"),
    ("R022", "Expense Claims", "Finance", "Internal"),
    ("R023", "Cloud Admin Console", "Technology", "Restricted"),
    ("R024", "Public Records Archive", "Legal", "Internal"),
]


def main() -> None:
    DATA.mkdir(parents=True, exist_ok=True)
    users = []
    departments = ["Academic", "Finance", "Technology", "People", "Operations", "Governance", "Security", "Legal", "Product", "Leadership", "Corporate Affairs", "Privacy", "Research"]
    for index, name in enumerate(FIRST_NAMES, start=1):
        users.append({
            "id": f"U{index:03d}", "name": name,
            "department": departments[(index - 1) % len(departments)],
            "title": "Sample staff" if index > 2 else ("Student" if index == 1 else "Research assistant"),
            "record_type": "synthetic_sample",
        })

    groups = [{"id": ident, "name": name, "department": dept} for ident, name, dept in GROUPS]
    resources = [{"id": ident, "name": name, "department": dept, "sensitivity": sensitivity}
                 for ident, name, dept, sensitivity in RESOURCES]

    memberships = [
        {"id": "M001", "member_type": "user", "member_id": "U001", "group_id": "G001"},
        {"id": "M002", "member_type": "group", "member_id": "G001", "group_id": "G002"},
        {"id": "M003", "member_type": "user", "member_id": "U002", "group_id": "G001"},
        {"id": "M004", "member_type": "user", "member_id": "U002", "group_id": "G003"},
        {"id": "M005", "member_type": "group", "member_id": "G003", "group_id": "G002"},
    ]
    membership_pairs = {(item["member_id"], item["group_id"]) for item in memberships}

    def add_membership(member_type: str, member_id: str, group_id: str) -> None:
        pair = (member_id, group_id)
        if pair not in membership_pairs:
            memberships.append({
                "id": f"M{len(memberships) + 1:03d}", "member_type": member_type,
                "member_id": member_id, "group_id": group_id,
            })
            membership_pairs.add(pair)

    # Curated, acyclic nested groups create meaningful multi-hop inheritance.
    for child, parent in [
        ("G005", "G004"), ("G007", "G006"), ("G010", "G006"),
        ("G012", "G003"), ("G014", "G012"), ("G013", "G002"),
        ("G011", "G006"), ("G015", "G003"), ("G016", "G006"),
        ("G017", "G003"), ("G018", "G013"), ("G019", "G004"),
        ("G020", "G012"), ("G021", "G014"), ("G022", "G006"),
        ("G023", "G002"), ("G024", "G014"),
        ("G025", "G002"), ("G026", "G001"), ("G027", "G020"),
        ("G028", "G015"), ("G029", "G014"), ("G030", "G023"),
    ]:
        add_membership("group", child, parent)

    curated = {
        1: ["G001"], 2: ["G001", "G003"], 3: ["G002"], 4: ["G004"],
        5: ["G005"], 6: ["G006"], 7: ["G007"], 8: ["G008"], 9: ["G009"],
        10: ["G010"], 11: ["G011"], 12: ["G012"], 13: ["G013"], 14: ["G014"],
        15: ["G015"], 16: ["G016"], 17: ["G017"], 18: ["G018"],
        19: ["G019"], 20: ["G020"], 21: ["G021"], 22: ["G022"],
        23: ["G023"], 24: ["G024"],
        101: ["G025"], 102: ["G026"], 103: ["G027"],
        104: ["G028"], 105: ["G029"], 106: ["G030"],
    }
    group_ids = [item[0] for item in GROUPS]
    for user_num in range(1, len(users) + 1):
        assignments = curated.get(user_num)
        if assignments is None:
            base = group_ids[(user_num * 7 + 2) % len(group_ids)]
            assignments = [base]
            if user_num % 4 == 0:
                second = group_ids[(user_num * 3 + 5) % len(group_ids)]
                if second != base:
                    assignments.append(second)
        for group_id in assignments:
            add_membership("user", f"U{user_num:03d}", group_id)

    permissions = []
    permission_keys = set()

    def add_permission(subject_type: str, subject_id: str, resource_id: str, action: str) -> None:
        key = (subject_type, subject_id, resource_id, action)
        if key not in permission_keys:
            permissions.append({
                "id": f"P{len(permissions) + 1:03d}", "subject_type": subject_type,
                "subject_id": subject_id, "resource_id": resource_id, "action": action,
            })
            permission_keys.add(key)

    # Keep the proposal's reference records and identifiers stable.
    add_permission("group", "G002", "R001", "read")  # P001
    add_permission("group", "G002", "R001", "write") # P002
    group_grants = {
        "G002": [("R009", "read")],
        "G003": [("R008", "read"), ("R010", "read")],
        "G004": [("R003", "read"), ("R003", "write"), ("R011", "read")],
        "G005": [("R003", "admin"), ("R004", "write")],
        "G006": [("R005", "read"), ("R005", "write"), ("R006", "read")],
        "G007": [("R005", "admin"), ("R006", "write"), ("R006", "admin")],
        "G008": [("R002", "read"), ("R002", "write"), ("R004", "read")],
        "G009": [("R001", "read"), ("R003", "read"), ("R004", "admin"), ("R009", "read")],
        "G010": [("R005", "read")],
        "G011": [("R007", "read"), ("R007", "write"), ("R008", "read")],
        "G012": [("R008", "read"), ("R010", "read"), ("R010", "write")],
        "G013": [("R011", "read"), ("R011", "write"), ("R002", "read")],
        "G014": [("R012", "read"), ("R012", "write"), ("R010", "admin")],
        "G015": [("R014", "read"), ("R014", "write")],
        "G016": [("R015", "read"), ("R015", "write")],
        "G017": [("R007", "read"), ("R013", "read")],
        "G018": [("R016", "read"), ("R016", "write")],
        "G019": [("R013", "read"), ("R013", "write")],
        "G020": [("R017", "read"), ("R017", "admin")],
        "G021": [("R014", "read"), ("R016", "read")],
        "G022": [("R015", "read"), ("R005", "read")],
        "G023": [("R018", "read"), ("R018", "write")],
        "G024": [("R012", "read"), ("R012", "admin"), ("R018", "read")],
        "G025": [("R020", "read"), ("R020", "write"), ("R008", "read")],
        "G026": [("R019", "read"), ("R001", "read")],
        "G027": [("R017", "read"), ("R017", "admin"), ("R021", "read")],
        "G028": [("R014", "read"), ("R014", "write"), ("R024", "read")],
        "G029": [("R006", "read"), ("R006", "write"), ("R023", "read")],
        "G030": [("R018", "read"), ("R018", "write"), ("R018", "admin")],
    }
    for group_id, grants in group_grants.items():
        for resource_id, action in grants:
            add_permission("group", group_id, resource_id, action)
    direct_grants = [
        ("U003", "R002", "read"), ("U015", "R011", "write"),
        ("U022", "R009", "admin"), ("U030", "R006", "read"),
        ("U041", "R010", "read"), ("U050", "R012", "read"),
    ]
    for user_id, resource_id, action in direct_grants:
        add_permission("user", user_id, resource_id, action)

    policies = []

    def add_policy(subject_type: str, subject_id: str, resource_id: str, action: str,
                   effect: str, description: str, category: str) -> None:
        policies.append({
            "id": f"POL{len(policies) + 1:03d}", "subject_type": subject_type,
            "subject_id": subject_id, "resource_id": resource_id, "action": action,
            "effect": effect, "description": description, "category": category,
        })

    policy_rows = [
        ("group", "G001", "R001", "read", "allow", "Students may read the Department Report", "Academic use"),
        ("user", "U001", "R001", "write", "deny", "Ali must not write the Department Report", "Least privilege"),
        ("group", "G004", "R003", "read", "allow", "Finance Analysts may read the Budget Forecast", "Finance access"),
        ("group", "G004", "R003", "write", "allow", "Finance Analysts may update the Budget Forecast", "Finance access"),
        ("group", "G005", "R003", "admin", "allow", "Finance Approvers may administer the Budget Forecast", "Approval control"),
        ("group", "G006", "R005", "read", "allow", "Engineering may read the Source Repository", "Engineering access"),
        ("group", "G006", "R005", "write", "allow", "Engineering may update the Source Repository", "Engineering access"),
        ("group", "G007", "R005", "admin", "Engineering Leads may administer the Source Repository", "Privileged access"),
        ("group", "G008", "R002", "write", "Human Resources may update the Employee Roster", "People data"),
        ("group", "G009", "R001", "read", "Executives may read the Department Report", "Leadership access"),
        ("group", "G010", "R005", "write", "Interns must not write the Source Repository", "Least privilege"),
        ("group", "G003", "R008", "admin", "Audit Reviewers must not administer the Research Dataset", "Separation of duties"),
        ("group", "G012", "R008", "read", "Compliance Reviewers may read the Research Dataset", "Compliance"),
        ("user", "U003", "R002", "read", f"{users[2]['name']} may directly read the Employee Roster", "Direct grant"),
        ("user", "U005", "R004", "write", f"{users[4]['name']} may update the Payroll Ledger", "Finance access"),
        ("group", "G011", "R007", "write", "Data Science may update the Customer Export", "Data access"),
        ("group", "G002", "R001", "admin", "Department Members must not administer the Department Report", "Least privilege"),
        ("user", "U002", "R003", "write", "Sara must not write the Budget Forecast", "Least privilege"),
        ("group", "G014", "R010", "admin", "Security Operations may administer the Access Review Register", "Security operations"),
        ("group", "G014", "R012", "write", "Security Operations may update Security Event Logs", "Security operations"),
        ("group", "G006", "R005", "write", "Engineering write access requires an explicit exception review", "Conflicting rule example"),
        ("user", "U004", "R003", "write", f"{users[3]['name']} must not update the Budget Forecast", "Individual restriction"),
        ("group", "G003", "R010", "read", "Audit Reviewers may read the Access Review Register", "Audit access"),
        ("group", "G003", "R010", "write", "Audit Reviewers must not change the Access Review Register", "Separation of duties"),
        ("group", "G013", "R011", "write", "Support Operations may update Vendor Contracts", "Operations access"),
        ("group", "G009", "R004", "admin", "Executives must not administer the Payroll Ledger", "Sensitive payroll"),
        ("group", "G008", "R004", "read", "Human Resources must not read the Payroll Ledger", "Sensitive payroll"),
        ("group", "G011", "R008", "read", "Data Science may read the Research Dataset", "Research access"),
        ("group", "G002", "R009", "read", "Department Members may read the Policy Manual", "General access"),
        ("group", "G012", "R010", "write", "Compliance Reviewers must not modify the Access Review Register", "Compliance"),
        ("group", "G007", "R006", "admin", "Engineering Leads may administer the Incident Archive", "Incident response"),
        ("group", "G005", "R004", "write", "Finance Approvers may update Payroll Ledger exports", "Finance access"),
        ("user", "U015", "R011", "write", f"{users[14]['name']} may update Vendor Contracts directly", "Direct grant"),
        ("user", "U022", "R009", "admin", f"{users[21]['name']} may administer the Policy Manual", "Direct grant"),
        ("group", "G013", "R011", "admin", "Support Operations must not administer Vendor Contracts", "Least privilege"),
        ("group", "G003", "R008", "read", "Audit Reviewers may read the Research Dataset", "Audit access"),
        ("group", "G001", "R001", "write", "Students must not write the Department Report", "Least privilege"),
        ("group", "G011", "R007", "write", "Data exports require review before modification", "Data handling"),
        ("group", "G010", "R005", "read", "Interns may read the Source Repository", "Intern access"),
        ("user", "U030", "R006", "read", f"{users[29]['name']} must not directly read the Incident Archive", "Individual restriction"),
        ("group", "G014", "R012", "read", "Security Operations may read Security Event Logs", "Security operations"),
        ("group", "G008", "R002", "read", "Human Resources may read the Employee Roster", "People data"),
        ("user", "U050", "R012", "read", f"{users[49]['name']} may directly read Security Event Logs", "Direct grant"),
        ("group", "G015", "R014", "read", "allow", "Legal Services may review Legal Case Files", "Legal access"),
        ("group", "G015", "R014", "write", "allow", "Legal Services may update Legal Case Files", "Legal access"),
        ("group", "G015", "R014", "admin", "deny", "Legal Services must not administer Legal Case Files", "Separation of duties"),
        ("group", "G016", "R015", "read", "allow", "Product Management may read the Product Roadmap", "Product access"),
        ("group", "G016", "R015", "write", "allow", "Product Management may update the Product Roadmap", "Product access"),
        ("group", "G017", "R013", "read", "allow", "Data Governance may review Supplier Orders", "Data governance"),
        ("group", "G017", "R013", "write", "deny", "Data Governance review is read-only for Supplier Orders", "Separation of duties"),
        ("group", "G018", "R016", "read", "allow", "Customer Success may review support cases", "Customer operations"),
        ("group", "G018", "R016", "write", "allow", "Customer Success may update support cases", "Customer operations"),
        ("group", "G019", "R013", "write", "allow", "Procurement may update Supplier Orders", "Procurement access"),
        ("group", "G019", "R013", "admin", "deny", "Procurement may not administer Supplier Orders", "Least privilege"),
        ("group", "G020", "R017", "read", "allow", "Privacy Office may review Privacy Requests", "Privacy access"),
        ("group", "G020", "R017", "admin", "deny", "Privacy Office administration requires separate approval", "Separation of duties"),
        ("group", "G021", "R014", "read", "allow", "Risk Management may review Legal Case Files", "Risk oversight"),
        ("group", "G021", "R016", "write", "deny", "Risk Management may not modify Customer Support Cases", "Independent oversight"),
        ("group", "G022", "R015", "read", "allow", "Quality Assurance may review the Product Roadmap", "Quality assurance"),
        ("group", "G022", "R005", "write", "deny", "Quality Assurance may not change source code", "Separation of duties"),
        ("group", "G023", "R018", "write", "allow", "Communications may update the Public Communications Plan", "Communications access"),
        ("group", "G023", "R018", "admin", "deny", "Communications may not administer publication controls", "Least privilege"),
        ("group", "G024", "R012", "admin", "allow", "Cloud Operations may administer Security Event Logs", "Cloud operations"),
        ("group", "G024", "R012", "write", "deny", "Cloud Operations write access to Security Event Logs is restricted", "Least privilege"),
        ("group", "G025", "R020", "read", "allow", "Graduate Researchers may read Grant Proposals", "Research access"),
        ("group", "G025", "R020", "write", "deny", "Graduate Researchers may not modify submitted Grant Proposals", "Research integrity"),
        ("group", "G026", "R019", "read", "allow", "Student Assistants may review Admissions Records", "Academic access"),
        ("group", "G027", "R017", "read", "allow", "Data Protection may review Privacy Requests", "Privacy access"),
        ("group", "G027", "R017", "admin", "deny", "Data Protection administration requires separate approval", "Separation of duties"),
        ("group", "G028", "R014", "write", "allow", "Contract Review may update Legal Case Files", "Legal access"),
        ("group", "G028", "R014", "admin", "deny", "Contract Review may not administer Legal Case Files", "Least privilege"),
        ("group", "G029", "R006", "read", "allow", "Incident Responders may review the Incident Archive", "Incident response"),
        ("group", "G029", "R006", "write", "deny", "Incident Responders require approval before changing archived evidence", "Evidence protection"),
        ("group", "G030", "R018", "write", "allow", "Communications Approvers may publish the communications plan", "Communications access"),
        ("group", "G030", "R018", "admin", "deny", "Communications Approvers may not change publication controls", "Separation of duties"),
        ("group", "G025", "R019", "read", "allow", "Graduate Researchers may read Admissions Records", "Academic access"),
        ("group", "G029", "R023", "read", "deny", "Incident Responders may not inspect the cloud control console", "Privileged access"),
    ]
    for row in policy_rows:
        # Most rows use a compact six-field form; determine their explicit effect
        # from the policy's natural-language intent, then store the full schema.
        if len(row) == 6:
            subject_type, subject_id, resource_id, action, description, category = row
            lowered = description.lower()
            effect = "deny" if ("must not" in lowered or "requires an explicit exception" in lowered or "require review" in lowered) else "allow"
            row = (subject_type, subject_id, resource_id, action, effect, description, category)
        add_policy(*row)

    sample_data = {
        "metadata": {
            "title": "AccessTrace Synthetic Demonstration Environment",
            "version": "2.0.0",
            "synthetic": True,
            "description": "Fictional records for local academic demonstration; not a real organization directory.",
        },
        "users": users,
        "groups": groups,
        "resources": resources,
        "memberships": memberships,
        "permissions": permissions,
    }
    policy_doc = {
        "metadata": {"version": "2.0.0", "rule_model": "explicit allow/deny; deny takes precedence"},
        "policies": policies,
    }
    (DATA / "sample_data.json").write_text(json.dumps(sample_data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    (DATA / "policies.json").write_text(json.dumps(policy_doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("Generated:", len(users), "users,", len(groups), "groups,", len(resources), "resources,",
          len(memberships), "memberships,", len(permissions), "permissions,", len(policies), "policies")


if __name__ == "__main__":
    main()
