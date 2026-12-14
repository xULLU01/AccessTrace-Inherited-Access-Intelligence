# AccessTrace walkthrough

## Guided tour

1. **Workspace overview:** Introduce the fictional local environment: 140 people, 30 teams/groups, 24 protected resources, 194 memberships, 80 grants, and 77 explicit rules.
2. **Scenario Lab:** Show Ayesha → Interns → Engineering → Source Repository → Write. She has no individual repository grant; the nested group path supplies write access and applicable restrictions create a Potential Violation.
3. **Custom access check:** Select a team category, person, resource department, resource, and exact action. Review every valid path and the rules that apply to that request.
4. **Environment Studio:** Add a person and optionally select their initial team in the same step; the new person is immediately selected in Analysis and Graph. Add a resource permission and optionally create an allow/deny rule. Use Edit or Remove to manage any record in the working copy; dependency checks prevent deleting referenced records until their links are removed. Go back to Access Analysis and test the resulting path. Changes are stored in the browser's working copy; use Reset to Sample to discard them. The bundled JSON files remain untouched.
5. **Network graph:** Use Highlight Path to carry an analysis into the graph. The graph background, nodes, and route reflect green or red result states; leaving the checked view resets it to neutral glass. Expand to all people/resources when needed.
6. **What-if Simulation:** Remove Sara's Students membership. Before: two routes. After: one remains through Audit Reviewers and Department Members; effective access remains, now with No Applicable Policy. The original working data is unchanged by the simulation.
7. **Policy and data views:** Search the rule catalog and browse the current working-copy people, teams, resources, memberships, and grants.

## Decision and safety notes

- **Exact actions:** Read, write, and admin are evaluated independently.
- **Nested groups:** A user's access can flow through one or more containing groups to a permission-bearing group.
- **Rules do not grant access:** An allow/deny rule only describes explicit policy intent; an effective permission path is evaluated separately.
- **Deny precedence:** If an effective path and an applicable deny rule both exist, the result is Potential Violation.
- **No default deny:** Effective access without a matching explicit policy is No Applicable Policy, not automatically a violation.
- **No effective path:** If no valid grant path exists for the requested action, the result is No Effective Access.
- **Working-copy changes:** Studio changes live in browser storage and are sent to the local app for validation, graphing, and analysis. They do not update bundled JSON files or connect to a live directory. What-if removals operate on a temporary copy and leave the working copy unchanged.
- **Scope:** All people, groups, resources, grants, and rules are fictional examples. Results model this dataset; they are not enforcement decisions for a real organization.
