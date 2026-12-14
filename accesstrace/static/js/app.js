/* AccessTrace local UI. Cytoscape is vendored under static/vendor; no CDN needed. */
const state = { summary: {}, users: [], groups: [], resources: [], memberships: [], permissions: [], policies: [], cy: null, graph: null, environment: null, baseEnvironment: null, draftActive: false, cascades: {}, mutationBusy: false };
const $ = (selector) => document.querySelector(selector);
const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const pageNames = { overview: "Overview", scenarios: "Scenario lab", analyze: "Access analysis", graph: "Network graph", builder: "Environment studio", simulate: "What-if simulation", policies: "Policy rules", data: "Dataset explorer" };

async function api(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { "Content-Type": "application/json", ...(options.headers || {}) } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message || body.error || `Request failed (${response.status})`);
  return body;
}
function notify(message, error = false) {
  const toast = $("#toast"); toast.textContent = message; toast.classList.toggle("error", error); toast.hidden = false;
  clearTimeout(notify.timer); notify.timer = setTimeout(() => { toast.hidden = true; }, 5200);
}
function setStudioBusy(busy) {
  state.mutationBusy=busy;
  document.querySelectorAll('#page-builder button[type="submit"],#delete-record,#builder-reset,#edit-kind,#edit-record').forEach(control=>{control.disabled=busy;});
}
function applyAccessMood(classification) {
  const mood = classification === "Policy Compliant" ? "allowed" :
    (classification === "Potential Violation" || classification === "No Effective Access") ? "blocked" : "unclassified";
  document.body.dataset.accessState = mood;
  document.body.dataset.accessClassification = classification;
  applyGraphMood();
}
function clearAccessMood() {
  delete document.body.dataset.accessState;
  delete document.body.dataset.accessClassification;
  applyGraphMood();
}
function setPage(name) {
  const current = document.querySelector(".page.active")?.id.replace("page-", "");
  if (current && current !== name && name !== "graph" && document.body.dataset.accessState) clearAccessMood();
  document.querySelectorAll(".page").forEach((section) => { const active = section.id === `page-${name}`; section.hidden = !active; section.classList.toggle("active", active); });
  document.querySelectorAll(".nav-link").forEach((button) => button.classList.toggle("active", button.dataset.page === name));
  $("#page-heading").textContent = pageNames[name] || "AccessTrace";
  $("#breadcrumb").textContent = `ACCESS INTELLIGENCE / ${(pageNames[name] || "").toUpperCase()}`;
  if (name === "graph" && state.cy) setTimeout(() => state.cy.resize().fit(), 50);
}
function subjectName(type, id) {
  const list = type === "user" ? state.users : type === "group" ? state.groups : state.resources;
  return list.find((item) => item.id === id)?.name || "Unknown sample record";
}
function entityName(id) {
  const record = [...state.users, ...state.groups, ...state.resources].find((item) => item.id === id);
  return record?.name || "Unknown sample record";
}
function initCascade(categorySelector, entitySelector, initialRecords, categoryFn, categoryPrompt, entityPrompt, includeAll = false, allLabel = "All records") {
  const category = $(categorySelector), entity = $(entitySelector);
  let records = initialRecords;
  function refresh() {
    const selectedCategory = category.value;
    if (!selectedCategory) {
      entity.innerHTML = `<option value="">${escapeHTML(entityPrompt)}</option>`;
      entity.disabled = true;
      return;
    }
    const shown = selectedCategory === "__all__" ? records : records.filter((record) => categoryFn(record) === selectedCategory);
    entity.innerHTML = `<option value="">Choose a name</option>` + (includeAll && selectedCategory === "__all__" ? `<option value="all">${escapeHTML(allLabel)}</option>` : "") +
      [...shown].sort((a, b) => a.name.localeCompare(b.name)).map((record) => `<option value="${escapeHTML(record.id)}">${escapeHTML(record.name)}</option>`).join("");
    entity.disabled = false;
  }
  function rebuild(newRecords, preserve = true) {
    const oldCategory = preserve ? category.value : "";
    const oldEntity = preserve ? entity.value : "";
    records = newRecords;
    const categories = [...new Set(records.map(categoryFn))].sort((a, b) => a.localeCompare(b));
    const stillInOldCategory = records.some(record=>record.id===oldEntity&&categoryFn(record)===oldCategory);
    const movedRecord = oldEntity&&oldEntity!=="all"?records.find(record=>record.id===oldEntity):null;
    const nextCategory = stillInOldCategory?oldCategory:movedRecord?categoryFn(movedRecord):oldCategory;
    category.innerHTML = `<option value="">${escapeHTML(categoryPrompt)}</option>` +
      (includeAll ? `<option value="__all__">${escapeHTML(allLabel)}</option>` : "") +
      categories.map((value) => `<option value="${escapeHTML(value)}">${escapeHTML(value)}</option>`).join("");
    category.value = categories.includes(nextCategory) || (includeAll && nextCategory === "__all__") ? nextCategory : "";
    refresh();
    if (oldEntity && [...entity.options].some((option) => option.value === oldEntity)) entity.value = oldEntity;
  }
  category.addEventListener("change", refresh);
  rebuild(records, false);
  return {
    category, entity, refresh,
    update(newRecords) { rebuild(newRecords, true); },
    set(id) {
      const record = records.find((item) => item.id === id);
      if (!record) return;
      category.value = categoryFn(record);
      refresh();
      entity.value = id;
    },
  };
}
function setCascade(name, id) { state.cascades?.[name]?.set(id); }
function focusUserEverywhere(id) {
  ["anUser","simUser","scenarioUser","graphUser"].forEach(key=>setCascade(key,id));
  filterGraph();
}
function focusResourceEverywhere(id) {
  ["anResource","simResource","scenarioResource","graphResource"].forEach(key=>setCascade(key,id));
  filterGraph();
}
function peopleByTeam() {
  return state.users.flatMap((user) => {
    const memberships = state.memberships.filter((m) => m.member_type === "user" && m.member_id === user.id);
    return memberships.length ? memberships.map((m) => {
      const group = state.groups.find((g) => g.id === m.group_id);
      return { ...user, browseCategory: `${group.name} · ${group.department}` };
    }) : [{ ...user, browseCategory: `Unassigned · ${user.department || "General"}` }];
  });
}
function populateForms() {
  const people = peopleByTeam();
  state.cascades = {
    anUser: initCascade("#an-department", "#an-user", people, (r) => r.browseCategory, "Choose team / group", "Choose person"),
    anResource: initCascade("#an-resource-department", "#an-resource", state.resources, (r) => r.department || "General", "Choose department", "Choose resource"),
    simUser: initCascade("#sim-department", "#sim-user", people, (r) => r.browseCategory, "Choose team / group", "Choose person"),
    simResource: initCascade("#sim-resource-department", "#sim-resource", state.resources, (r) => r.department || "General", "Choose department", "Choose resource"),
    scenarioUser: initCascade("#scenario-department", "#scenario-user", people, (r) => r.browseCategory, "Choose team / group", "Choose person"),
    scenarioResource: initCascade("#scenario-resource-category", "#scenario-resource", state.resources, (r) => r.department || "General", "Choose department", "Choose resource"),
    graphUser: initCascade("#graph-person-category", "#graph-user", people, (r) => r.browseCategory, "Person category", "Choose person", true, "All people"),
    graphResource: initCascade("#graph-resource-category", "#graph-resource", state.resources, (r) => r.department || "General", "Resource area", "Choose resource", true, "All resources"),
  };
  setCascade("graphUser", state.users.some((u) => u.id === "U001") ? "U001" : state.users[0]?.id);
  setCascade("graphResource", state.resources.some((r) => r.id === "R001") ? "R001" : state.resources[0]?.id);
  $("#graph-action").value = "read";
  updateBuilderSelects(); updateSimulationTargets();
}
function refreshCascades() {
  const people = peopleByTeam();
  state.cascades.anUser.update(people); state.cascades.simUser.update(people);
  state.cascades.scenarioUser.update(people); state.cascades.graphUser.update(people);
  ["anResource", "simResource", "scenarioResource", "graphResource"].forEach((key) => state.cascades[key].update(state.resources));
  const defaultUser=state.users.find(user=>user.id==="U001")||state.users[0];
  ["anUser","simUser","scenarioUser","graphUser"].forEach(key=>{const value=state.cascades[key].entity.value;if(!(key==="graphUser"&&value==="all")&&!state.users.some(user=>user.id===value)&&defaultUser)setCascade(key,defaultUser.id);});
  const defaultResource=state.resources.find(resource=>resource.id==="R001")||state.resources[0];
  ["anResource","simResource","scenarioResource","graphResource"].forEach(key=>{const value=state.cascades[key].entity.value;if(!(key==="graphResource"&&value==="all")&&!state.resources.some(resource=>resource.id===value)&&defaultResource)setCascade(key,defaultResource.id);});
  updateBuilderSelects(); updateSimulationTargets();
}
function renderOverview() {
  $("#count-users").textContent = state.summary.users;
  $("#count-groups").textContent = state.summary.groups;
  $("#count-resources").textContent = state.summary.resources;
  $("#count-relations").textContent = state.summary.memberships + state.summary.permissions;
  $("#count-policies").textContent = state.summary.policies;
  $("#nav-policy-count").textContent = state.summary.policies;
}
function updateSimulationTargets() {
  const kind = $("#sim-change").value;
  const category = $("#sim-target-category"), select = $("#sim-target");
  const reachable = new Set([$("#sim-user").value]);
  let reachedMore = true;
  while (reachedMore) {
    reachedMore = false;
    state.memberships.forEach((m) => { if (reachable.has(m.member_id) && !reachable.has(m.group_id)) { reachable.add(m.group_id); reachedMore = true; } });
  }
  category.innerHTML = '<option value="">Choose a category first</option>';
  select.innerHTML = '<option value="">Choose a category first</option>';
  select.disabled = true;
  if (kind === "remove_membership") {
    $("#sim-target-category-label").textContent = "Team department";
    $("#sim-target-label").textContent = "Membership to remove";
    state.simCandidates = state.memberships.filter((m) => reachable.has(m.member_id) && reachable.has(m.group_id));
    const areas = [...new Set(state.simCandidates.map((m) => state.groups.find((g) => g.id === m.group_id)?.department).filter(Boolean))].sort();
    category.innerHTML = '<option value="">Choose team department</option>' + areas.map((area) => `<option value="${escapeHTML(area)}">${escapeHTML(area)}</option>`).join("");
  } else {
    $("#sim-target-category-label").textContent = "Grant recipient type";
    $("#sim-target-label").textContent = "Permission to remove";
    state.simCandidates = state.permissions.filter((p) => p.resource_id === $("#sim-resource").value && p.action === $("#sim-action").value && reachable.has(p.subject_id));
    const types = [...new Set(state.simCandidates.map((p) => p.subject_type))];
    category.innerHTML = '<option value="">Choose grant type</option>' + types.map((type) => `<option value="${escapeHTML(type)}">${type === "group" ? "Team / group grant" : "Person-specific grant"}</option>`).join("");
  }
  category.onchange = () => {
    const selected = category.value;
    let targets = state.simCandidates || [];
    if (kind === "remove_membership") targets = targets.filter((m) => state.groups.find((g) => g.id === m.group_id)?.department === selected);
    else targets = targets.filter((p) => p.subject_type === selected);
    const describe = kind === "remove_membership" ? (m) => {
      const member = subjectName(m.member_type, m.member_id), group = subjectName("group", m.group_id);
      return m.member_type === "user" ? `${member} is in ${group}` : `${member} is nested in ${group}`;
    } : (p) => `${subjectName(p.subject_type, p.subject_id)} · ${p.action} · ${subjectName("resource", p.resource_id)}`;
    select.innerHTML = '<option value="">Choose a relationship</option>' + targets.map((r) => `<option value="${escapeHTML(r.id)}">${escapeHTML(describe(r))}</option>`).join("");
    select.disabled = targets.length === 0;
  };
}
function fillGroupedSelect(selector, records, categoryFn, placeholder) {
  const select = $(selector), previous = select.value;
  const grouped = new Map();
  records.forEach((record) => {
    const category = categoryFn(record) || "General";
    if (!grouped.has(category)) grouped.set(category, []);
    grouped.get(category).push(record);
  });
  select.innerHTML = `<option value="">${escapeHTML(placeholder)}</option>` + [...grouped.keys()].sort().map((category) =>
    `<optgroup label="${escapeHTML(category)}">${grouped.get(category).sort((a,b)=>a.name.localeCompare(b.name)).map((record)=>`<option value="${escapeHTML(record.id)}">${escapeHTML(record.name)}</option>`).join("")}</optgroup>`
  ).join("");
  if ([...select.options].some((option) => option.value === previous)) select.value = previous;
}
function updateBuilderSelects() {
  if (!$("#new-member-id")) return;
  const memberType = $("#new-member-type").value;
  fillGroupedSelect("#new-member-id", memberType === "user" ? state.users : state.groups, (r) => r.department, memberType === "user" ? "Choose a person" : "Choose a nested team");
  fillGroupedSelect("#new-membership-group", state.groups, (r) => r.department, "Choose containing team");
  fillGroupedSelect("#new-person-team", state.groups, (r) => r.department, "No team yet (optional)");
  const permissionType = $("#new-permission-type").value;
  fillGroupedSelect("#new-permission-subject", permissionType === "user" ? state.users : state.groups, (r) => r.department, "Choose recipient");
  fillGroupedSelect("#new-permission-resource", state.resources, (r) => r.department, "Choose resource");
  const policyType = $("#new-policy-type").value;
  fillGroupedSelect("#new-policy-subject", policyType === "user" ? state.users : state.groups, (r) => r.department, "Choose person or team");
  fillGroupedSelect("#new-policy-resource", state.resources, (r) => r.department, "Choose resource");
}
function friendlyWorkspaceError(message) {
  const text = String(message || "Workspace change could not be saved.");
  if (/cycle/i.test(text)) return "That nested-group link would create a circular path. Choose a different containing team.";
  if (/duplicate membership/i.test(text)) return "That person or nested group already belongs to the selected team.";
  if (/duplicate permission/i.test(text)) return "That recipient already has this exact permission on the selected resource.";
  if (/duplicate id/i.test(text)) return "This entry conflicts with an existing workspace record.";
  if (/membership .*references unknown group_id/i.test(text)) return "This team still has members or nested teams. Remove those memberships first, then try again.";
  if (/membership .*references unknown (user|group)/i.test(text)) return "This person or team is still linked through a membership. Remove those memberships first, then try again.";
  if (/permission .*references (an invalid subject|unknown resource_id)/i.test(text)) return "A permission grant still refers to this person, team, or resource. Remove or edit the grant first.";
  if (/policy .*references (an invalid subject|unknown resource_id)/i.test(text)) return "A policy rule still refers to this person, team, or resource. Remove or edit the rule first.";
  const labels = [...state.users, ...state.groups, ...state.resources].map((item) => [item.id, item.name]).sort((a,b)=>b[0].length-a[0].length);
  let friendly = text;
  labels.forEach(([id,name]) => { friendly = friendly.replaceAll(id, name); });
  return friendly.replace(/\b(?:POL|[UGRMP])\d+\b/g, "another record");
}
function withWorkingCopy(payload) {
  return state.draftActive ? { ...payload, environment: state.environment } : payload;
}
function nextRecordId(prefix, records) {
  const max = records.reduce((value, record) => Math.max(value, Number(String(record.id).match(/(\d+)$/)?.[1] || 0)), 0);
  return `${prefix}${String(max + 1).padStart(3, "0")}`;
}
function recordDescription(section, record) {
  if (section === "users") return `${record.name} · ${record.department || "No department"} · ${record.title || "Person"}`;
  if (section === "groups") return `${record.name} · ${record.department || "No department"}`;
  if (section === "resources") return `${record.name} · ${record.department || "No department"}`;
  if (section === "memberships") return `${entityName(record.member_id)} ${record.member_type === "user" ? "joined" : "was nested in"} ${subjectName("group", record.group_id)}`;
  if (section === "permissions") return `${subjectName(record.subject_type, record.subject_id)} · ${record.action} · ${subjectName("resource", record.resource_id)}`;
  return `${subjectName(record.subject_type, record.subject_id)} · ${record.effect} · ${subjectName("resource", record.resource_id)} · ${record.action}`;
}
function renderBuilderChanges() {
  const base=state.baseEnvironment,env=state.environment;if(!base||!env)return;
  const changes=[],sections=[
    ["users","Person"],["groups","Team"],["resources","Resource"],["memberships","Membership"],["permissions","Permission grant"],
  ];
  sections.forEach(([section,label])=>{
    const before=base.data[section],after=env.data[section],oldById=new Map(before.map(r=>[r.id,r])),newById=new Map(after.map(r=>[r.id,r]));
    before.forEach(r=>{if(!newById.has(r.id))changes.push({type:`Removed · ${label}`,text:["users","groups","resources"].includes(section)?r.name:`${label} removed from this working copy`});else if(JSON.stringify(r)!==JSON.stringify(newById.get(r.id)))changes.push({type:`Edited · ${label}`,text:recordDescription(section,newById.get(r.id))});});
    after.filter(r=>!oldById.has(r.id)).forEach(r=>changes.push({type:`Added · ${label}`,text:recordDescription(section,r)}));
  });
  const before=base.policies.policies,after=env.policies.policies,oldById=new Map(before.map(r=>[r.id,r])),newById=new Map(after.map(r=>[r.id,r]));
  before.forEach(r=>{if(!newById.has(r.id))changes.push({type:"Removed · Rule",text:"Policy rule removed from this working copy"});else if(JSON.stringify(r)!==JSON.stringify(newById.get(r.id)))changes.push({type:"Edited · Rule",text:recordDescription("policies",newById.get(r.id))});});
  after.filter(r=>!oldById.has(r.id)).forEach(r=>changes.push({type:"Added · Rule",text:recordDescription("policies",r)}));
  $("#builder-state").textContent=state.draftActive?"BROWSER WORKING COPY":"BASE SAMPLE";
  $("#builder-summary").textContent=changes.length?`${changes.length} local change${changes.length===1?"":"s"} saved in this browser`:"No local changes";
  $("#builder-counts").innerHTML=[["People",state.users.length],["Teams",state.groups.length],["Resources",state.resources.length],["Memberships",state.memberships.length],["Grants",state.permissions.length],["Rules",state.policies.length]].map(([label,value])=>`<span><b>${value}</b><small>${label}</small></span>`).join("");
  $("#builder-change-count").textContent=`${changes.length} change${changes.length===1?"":"s"}`;
  $("#builder-changes").innerHTML=changes.length?changes.map(c=>`<div class="builder-change"><b>${escapeHTML(c.type)}</b><span>${escapeHTML(c.text)}</span></div>`).join(""):'<div class="builder-empty">Add, edit, or remove a person, team, resource, membership, grant, or rule to see local changes listed here.</div>';
}
function clearStaleResults() {
  const message='<div class="empty-state"><div class="empty-logo">AT<span>↻</span></div><h3>Workspace changed</h3><p>The working copy changed since this check. Run it again to refresh the result against the latest data.</p></div>';
  ["#analysis-result","#scenario-result","#simulation-result"].forEach(selector=>{const panel=$(selector);if(panel)panel.innerHTML=message;});
  clearAccessMood();
}
async function syncEnvironmentViews(validation) {
  const data = state.environment.data;
  clearStaleResults();
  Object.assign(state, { users:data.users, groups:data.groups, resources:data.resources, memberships:data.memberships,
    permissions:data.permissions, policies:state.environment.policies.policies, summary:validation.summary, draftActive:JSON.stringify(state.environment)!==JSON.stringify(state.baseEnvironment) });
  refreshCascades(); renderOverview(); renderPolicies(); renderData(); renderScenarios(); renderBuilderChanges(); renderEditManager();
  $("#node-inspector").innerHTML='<span class="eyebrow">NODE INSPECTOR</span><div class="inspector-empty"><div>⌘</div><b>Select a graph node</b><small>Details and connected relationships appear here.</small></div>';
  const graph = await api("/api/graph", { method:"POST", body:JSON.stringify({environment:state.environment}) });
  initGraph(graph);
}
async function addDraftRecords(entries, successMessage) {
  if(state.mutationBusy){notify("Another workspace change is still being saved. Please wait.",true);return false;}
  setStudioBusy(true);
  const attached=entries.map(({section,record})=>({list:section==="policies"?state.environment.policies.policies:state.environment.data[section],record}));
  attached.forEach(({list,record})=>list.push(record));
  try {
    const validation=await api("/api/environment/validate",{method:"POST",body:JSON.stringify({environment:state.environment})});
    state.draftActive=true;localStorage.setItem("accesstrace.environment.draft.v1",JSON.stringify(state.environment));
    await syncEnvironmentViews(validation);notify(successMessage);return true;
  } catch(error) {
    attached.reverse().forEach(({list})=>list.pop());notify(friendlyWorkspaceError(error.message),true);return false;
  } finally { setStudioBusy(false); }
}
async function addDraftRecord(section,record,successMessage) { return addDraftRecords([{section,record}],successMessage); }
async function addPerson(event) {
  event.preventDefault();const f=event.currentTarget;
  const record={id:nextRecordId("U",state.users),name:$("#new-person-name").value.trim(),department:$("#new-person-department").value.trim(),title:$("#new-person-title").value.trim()||"Team member",record_type:"local_working_copy"};
  const teamId=$("#new-person-team").value, entries=[{section:"users",record}];
  if(teamId) entries.push({section:"memberships",record:{id:nextRecordId("M",state.memberships),member_type:"user",member_id:record.id,group_id:teamId}});
  const team=state.groups.find(g=>g.id===teamId);
  if(await addDraftRecords(entries,`${record.name} added${team?` to ${team.name}`:""}. Selected for analysis and graph.`)) {
    f.reset();$("#new-person-team").value="";
    focusUserEverywhere(record.id);
  }
}
async function addGroup(event) {
  event.preventDefault(); const f=event.currentTarget;
  const record={id:nextRecordId("G",state.groups),name:$("#new-group-name").value.trim(),department:$("#new-group-department").value.trim()};
  if(await addDraftRecord("groups",record,`${record.name} added to the local workspace.`)) f.reset();
}
async function addResource(event) {
  event.preventDefault(); const f=event.currentTarget;
  const record={id:nextRecordId("R",state.resources),name:$("#new-resource-name").value.trim(),department:$("#new-resource-department").value.trim(),sensitivity:$("#new-resource-sensitivity").value};
  if(await addDraftRecord("resources",record,`${record.name} added to the local workspace and selected in analysis/graph.`)) { f.reset(); focusResourceEverywhere(record.id); }
}
async function addMembership(event) {
  event.preventDefault(); const f=event.currentTarget;
  const record={id:nextRecordId("M",state.memberships),member_type:$("#new-member-type").value,member_id:$("#new-member-id").value,group_id:$("#new-membership-group").value};
  if(await addDraftRecord("memberships",record,"Membership added. Nested paths will include it in new checks.")) { f.reset(); if(record.member_type==="user") focusUserEverywhere(record.member_id); }
}
async function addPermission(event) {
  event.preventDefault(); const f=event.currentTarget;
  const record={id:nextRecordId("P",state.permissions),subject_type:$("#new-permission-type").value,subject_id:$("#new-permission-subject").value,resource_id:$("#new-permission-resource").value,action:$("#new-permission-action").value};
  if(await addDraftRecord("permissions",record,"Permission grant added to the local working copy.")) f.reset();
}
async function addPolicy(event) {
  event.preventDefault(); const f=event.currentTarget;
  const subjectType=$("#new-policy-type").value, subjectId=$("#new-policy-subject").value, resourceId=$("#new-policy-resource").value, action=$("#new-policy-action").value, effect=$("#new-policy-effect").value;
  const record={id:nextRecordId("POL",state.policies),subject_type:subjectType,subject_id:subjectId,resource_id:resourceId,action,effect,description:$("#new-policy-description").value.trim(),category:"Workspace rule"};
  if(await addDraftRecord("policies",record,"Policy rule added. Matching checks will include it immediately.")) f.reset();
}
function recordsForEdit(kind) {
  return kind === "policies" ? state.policies : state[kind] || [];
}
function editRecordLabel(kind, record) {
  if (kind === "users") return record.name;
  if (kind === "groups") return `${record.name} · ${record.department}`;
  if (kind === "resources") return `${record.name} · ${record.department}`;
  if (kind === "memberships") return `${subjectName(record.member_type,record.member_id)} → ${subjectName("group",record.group_id)}`;
  if (kind === "permissions") return `${subjectName(record.subject_type,record.subject_id)} → ${subjectName("resource",record.resource_id)} · ${record.action}`;
  return `${subjectName(record.subject_type,record.subject_id)} → ${subjectName("resource",record.resource_id)} · ${record.action} ${record.effect}`;
}
function editControl(field, label, value, options = null) {
  const control = options ? `<select data-edit-field="${field}">${options.map(([v,text])=>`<option value="${escapeHTML(v)}" ${String(v)===String(value)?"selected":""}>${escapeHTML(text)}</option>`).join("")}</select>` : `<input data-edit-field="${field}" value="${escapeHTML(value ?? "")}" ${field === "description" ? "maxlength=300" : ""}>`;
  return `<label>${label}${control}</label>`;
}
function editSelectOptions(kind, record, field) {
  if (field === "department") return [...new Set([...state.groups.map(x=>x.department),...state.resources.map(x=>x.department),...state.users.map(x=>x.department)].filter(Boolean))].sort().map(x=>[x,x]);
  if (field === "sensitivity") return ["Public","Internal","Confidential","Restricted"].map(x=>[x,x]);
  if (field === "action") return ["read","write","admin"].map(x=>[x,x[0].toUpperCase()+x.slice(1)]);
  if (field === "effect") return ["allow","deny"].map(x=>[x,x[0].toUpperCase()+x.slice(1)]);
  if (field === "member_type") return [["user","Person"],["group","Team / group"]];
  if (field === "subject_type") return [["user","Person"],["group","Team / group"]];
  if (field === "member_id") return (record.member_type === "group" ? state.groups : state.users).map(x=>[x.id,x.name]);
  if (field === "subject_id") return (record.subject_type === "group" ? state.groups : state.users).map(x=>[x.id,x.name]);
  if (field === "group_id") return state.groups.map(x=>[x.id,x.name]);
  if (field === "resource_id") return state.resources.map(x=>[x.id,x.name]);
  return null;
}
function editFieldDefs(kind, record) {
  const defs = {
    users:[["name","Name"],["department","Department"],["title","Role / title"]],
    groups:[["name","Team name"],["department","Department"]],
    resources:[["name","Resource name"],["department","Department"],["sensitivity","Sensitivity"]],
    memberships:[["member_type","Member type"],["member_id","Person or nested team"],["group_id","Containing team"]],
    permissions:[["subject_type","Recipient type"],["subject_id","Person or team"],["resource_id","Resource"],["action","Action"]],
    policies:[["subject_type","Rule applies to"],["subject_id","Person or team"],["resource_id","Resource"],["action","Action"],["effect","Effect"],["description","Plain-language rule"],["category","Rule category"]],
  }[kind] || [];
  return defs.map(([field,label])=>editControl(field,label,record[field],editSelectOptions(kind,record,field))).join("");
}
function renderEditFields(overrides = {}) {
  const kind=$("#edit-kind").value, record=recordsForEdit(kind).find(x=>x.id===$("#edit-record").value);
  $("#edit-fields").innerHTML=record?editFieldDefs(kind,{...record,...overrides}):"";
}
function renderEditManager() {
  const kind=$("#edit-kind").value, list=recordsForEdit(kind), select=$("#edit-record"), old=select.value;
  select.innerHTML=list.length?list.map(r=>`<option value="${escapeHTML(r.id)}">${escapeHTML(editRecordLabel(kind,r))}</option>`).join(""):'<option value="">No records available</option>';
  if(list.some(r=>r.id===old)) select.value=old;
  renderEditFields();
}
async function saveEditedRecord(event) {
  event.preventDefault();if(state.mutationBusy)return;
  const kind=$("#edit-kind").value,id=$("#edit-record").value,current=recordsForEdit(kind).find(r=>r.id===id);if(!current)return;
  setStudioBusy(true);
  const next=JSON.parse(JSON.stringify(state.environment)),list=kind==="policies"?next.policies.policies:next.data[kind],record=list.find(r=>r.id===id);
  $("#edit-fields").querySelectorAll("[data-edit-field]").forEach(input=>{record[input.dataset.editField]=input.value.trim();});
  try {
    const validation=await api("/api/environment/validate",{method:"POST",body:JSON.stringify({environment:next})});
    state.environment=next;localStorage.setItem("accesstrace.environment.draft.v1",JSON.stringify(next));await syncEnvironmentViews(validation);notify("Record updated in the local working copy.");
  } catch(error){notify(friendlyWorkspaceError(error.message),true);} finally {setStudioBusy(false);}
}
async function deleteEditedRecord() {
  if(state.mutationBusy)return;
  const kind=$("#edit-kind").value,id=$("#edit-record").value,current=recordsForEdit(kind).find(r=>r.id===id);if(!current)return;
  if(!window.confirm(`Remove “${editRecordLabel(kind,current)}” from this browser working copy?`))return;
  setStudioBusy(true);
  const next=JSON.parse(JSON.stringify(state.environment)),list=kind==="policies"?next.policies.policies:next.data[kind],index=list.findIndex(r=>r.id===id);list.splice(index,1);
  try {
    const validation=await api("/api/environment/validate",{method:"POST",body:JSON.stringify({environment:next})});
    state.environment=next;localStorage.setItem("accesstrace.environment.draft.v1",JSON.stringify(next));await syncEnvironmentViews(validation);notify("Record removed from the local working copy.");
  } catch(error){notify(friendlyWorkspaceError(error.message),true);} finally {setStudioBusy(false);}
}
async function resetWorkingCopy() {
  if(!state.baseEnvironment||state.mutationBusy)return;
  if(!window.confirm("Reset this browser workspace to the bundled sample and discard all local changes?"))return;
  setStudioBusy(true);
  try {
    const baseline=JSON.parse(JSON.stringify(state.baseEnvironment));
    const validation=await api("/api/environment/validate",{method:"POST",body:JSON.stringify({environment:baseline})});
    localStorage.removeItem("accesstrace.environment.draft.v1");state.environment=baseline;
    await syncEnvironmentViews(validation);populateForms();$("#graph-search").value="";state.cy?.elements().removeClass("path-highlight dimmed search-hit");filterGraph();notify("Workspace reset to the bundled sample.");
  } catch(error){notify(`Workspace reset failed: ${friendlyWorkspaceError(error.message)}`,true);} finally {setStudioBusy(false);}
}
const SCENARIOS = [
  { title: "Intern inherits source-code write access", category: "Nested overreach", user: "U010", resource: "R005", action: "write", outcome: "Potential Violation", lesson: "Ayesha is in Interns; Interns is nested inside Engineering. Engineering's repository write grant reaches her indirectly, while explicit restrictions conflict." },
  { title: "Student inherits a broad department grant", category: "Nested overreach", user: "U001", resource: "R001", action: "write", outcome: "Potential Violation", lesson: "Ali has no individual report grant. Students is nested in Department Members, whose group grant includes write." },
  { title: "A permitted read through nested groups", category: "Expected access", user: "U001", resource: "R001", action: "read", outcome: "Policy Compliant", lesson: "Trace the full Ali → Students → Department Members → Department Report path and its matching allow rule." },
  { title: "One removed group link leaves another route", category: "Residual access", user: "U002", resource: "R001", action: "read", outcome: "No Applicable Policy after simulation", lesson: "Sara belongs to both Students and Audit Reviewers. Removing Students does not remove her second route through Audit Reviewers." , simulate: { type: "remove_membership", target: "M003" } },
  { title: "Effective access with no matching policy", category: "Policy coverage", user: "U003", resource: "R001", action: "read", outcome: "No Applicable Policy", lesson: "Ayaan has an effective group grant, but no explicit rule matches this exact person, resource, and action. No default deny is assumed." },
  { title: "A rule does not create a permission", category: "No grant path", user: "U001", resource: "R001", action: "admin", outcome: "No Effective Access", lesson: "An applicable restriction exists, but neither Ali nor his groups have an admin grant on the report." },
  { title: "A direct person-specific grant", category: "Direct grant", user: "U003", resource: "R002", action: "read", outcome: "Policy Compliant", lesson: "Ayaan's direct permission is shown as a one-step path, separate from group inheritance." },
  { title: "Graduate researcher write restriction", category: "New extended sample", user: "U101", resource: "R020", action: "write", outcome: "Potential Violation", lesson: "Noman receives a Grant Proposals write grant from Graduate Researchers, but the group has an explicit restriction on modifying submissions." },
];
function renderScenarios() {
  $("#scenario-cards").innerHTML = SCENARIOS.map((scenario, index) => `<article class="scenario-card"><div class="scenario-card-top"><span>${String(index + 1).padStart(2, "0")}</span><em>${escapeHTML(scenario.category)}</em></div><h3>${escapeHTML(scenario.title)}</h3><p>${escapeHTML(scenario.lesson)}</p><div class="scenario-outcome">Expected: <b>${escapeHTML(scenario.outcome)}</b></div><button class="btn btn-small btn-ink scenario-launch" data-index="${index}">${scenario.simulate ? "Run before / after" : "Run this example"} <b>↗</b></button></article>`).join("");
  document.querySelectorAll(".scenario-launch").forEach((button) => button.addEventListener("click", () => launchScenario(SCENARIOS[Number(button.dataset.index)])));
}
function launchScenario(scenario) {
  if (scenario.simulate) {
    setPage("simulate"); setCascade("simUser", scenario.user); setCascade("simResource", scenario.resource);
    $("#sim-action").value = scenario.action; $("#sim-change").value = scenario.simulate.type; updateSimulationTargets();
    const target = state.memberships.find((m) => m.id === scenario.simulate.target);
    const group = state.groups.find((g) => g.id === target?.group_id);
    if (group) { $("#sim-target-category").value = group.department; $("#sim-target-category").dispatchEvent(new Event("change")); }
    $("#sim-target").value = scenario.simulate.target; $("#simulate-form").requestSubmit();
    return;
  }
  setCascade("scenarioUser", scenario.user); setCascade("scenarioResource", scenario.resource);
  $("#scenario-action").value = scenario.action; $("#scenario-question").value = scenario.title;
  setPage("scenarios"); $("#scenario-form").requestSubmit();
}
async function runScenarioCheck(event) {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button[type="submit"]'); button.disabled = true; button.textContent = "Checking scenario…";
  try {
    const result = await api("/api/analyze", { method: "POST", body: JSON.stringify(withWorkingCopy({ user_id: $("#scenario-user").value, resource_id: $("#scenario-resource").value, action: $("#scenario-action").value })) });
    const note = $("#scenario-question").value.trim();
    $("#scenario-result").innerHTML = analysisHTML(result, note ? `SCENARIO: ${note}` : "CUSTOM SCENARIO RESULT", "scenario-check-graph");
    bindHighlight(result, $("#scenario-result"), "scenario-check-graph"); applyAccessMood(result.classification); notify(`Scenario checked: ${result.classification}.`);
  } catch (error) { notify(error.message, true); }
  finally { button.disabled = false; button.innerHTML = 'Check this scenario <b>↗</b>'; }
}
function badgeClass(classification) {
  if (classification === "Policy Compliant") return "compliant";
  if (classification === "Potential Violation") return "violation";
  if (classification === "No Effective Access") return "no-access";
  if (classification === "No Applicable Policy") return "no-policy";
  return "";
}
function pathHTML(detail, index) {
  const nodes = detail.nodes || detail;
  return `<div class="path-item"><b>ROUTE ${String(index + 1).padStart(2, "0")}</b>${nodes.map((node) => `<code>${escapeHTML(entityName(node))}</code>`).join('<span class="path-arrow">→</span>')}</div>`;
}
function policyChips(policies) {
  if (!policies.length) return '<span class="rule-chip">No explicit rule covers this person, resource, and action.</span>';
  return `<div class="rule-chips">${policies.map((p) => `<div class="rule-chip"><strong>${escapeHTML(subjectName(p.subject_type, p.subject_id))}</strong><span class="${p.effect}">${escapeHTML(p.effect)}</span><br>${escapeHTML(p.description)}</div>`).join("")}</div>`;
}
function analysisHTML(result, title = "ANALYSIS RESULT", highlightId = "show-analysis-graph") {
  const details = result.path_details?.length ? result.path_details : (result.all_paths || []).map((nodes) => ({ nodes }));
  return `<div class="result-head"><div><span class="eyebrow">${title}</span><h3>${escapeHTML(subjectName("user", result.user_id))} → ${escapeHTML(subjectName("resource", result.resource_id))}</h3><p>${escapeHTML(result.action)} · Effective access: <b>${result.effective_access ? "Yes" : "No"}</b> · ${details.length} path(s)</p></div><span class="badge ${badgeClass(result.classification)}">${escapeHTML(result.classification)}</span></div>
    <div class="result-block"><h4>VALID PERMISSION PATHS</h4><div class="path-list">${details.length ? details.map(pathHTML).join("") : '<div class="path-item">No valid permission path for this exact action.</div>'}</div></div>
    <div class="result-block"><h4>APPLICABLE EXPLICIT RULES (${result.applicable_policies.length})</h4>${policyChips(result.applicable_policies)}</div>
    <div class="result-explanation">${escapeHTML(result.explanation)}</div>
    <div class="result-actions"><button type="button" class="btn btn-small btn-ink" id="${escapeHTML(highlightId)}">Highlight path in graph ↗</button></div>`;
}
function bindHighlight(result, root = document, buttonId = "show-analysis-graph") {
  root.querySelector(`#${buttonId}`)?.addEventListener("click", () => { setPage("graph"); if (window.highlightAnalysis) window.highlightAnalysis(result); });
}
async function runAnalysis(event) {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button[type="submit"]'); button.disabled = true; button.textContent = "Analyzing…";
  try {
    const result = await api("/api/analyze", { method: "POST", body: JSON.stringify(withWorkingCopy({ user_id: $("#an-user").value, resource_id: $("#an-resource").value, action: $("#an-action").value })) });
    $("#analysis-result").innerHTML = analysisHTML(result); bindHighlight(result); applyAccessMood(result.classification); notify("Analysis completed; result matches the backend decision rules.");
  } catch (error) { notify(error.message, true); }
  finally { button.disabled = false; button.innerHTML = 'Run analysis <b>↗</b>'; }
}
async function runSimulation(event) {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button[type="submit"]'); button.disabled = true; button.textContent = "Simulating…";
  const changeType = $("#sim-change").value;
  const field = changeType === "remove_membership" ? "membership_id" : "permission_id";
  try {
    const result = await api("/api/simulate", { method: "POST", body: JSON.stringify(withWorkingCopy({ user_id: $("#sim-user").value, resource_id: $("#sim-resource").value, action: $("#sim-action").value, change_type: changeType, [field]: $("#sim-target").value })) });
    const before = result.original, after = result.simulated;
    applyAccessMood(after.classification);
    $("#simulation-result").innerHTML = `<div class="result-head"><div><span class="eyebrow">COPY-BASED SIMULATION</span><h3>${escapeHTML(result.change.description)}</h3><p>${escapeHTML(subjectName("user", after.user_id))} → ${escapeHTML(subjectName("resource", after.resource_id))} · ${escapeHTML(after.action)}</p></div><span class="badge ${badgeClass(after.classification)}">${escapeHTML(after.classification)}</span></div>
      <div class="compare"><div class="compare-card"><small>BEFORE</small><b>${escapeHTML(before.classification)}</b><p>Effective access: ${before.effective_access ? "Yes" : "No"} · ${before.all_paths.length} path(s)</p></div><div class="compare-card after"><small>AFTER SIMULATED REMOVAL</small><b>${escapeHTML(after.classification)}</b><p>Effective access: ${after.effective_access ? "Yes" : "No"} · ${after.all_paths.length} path(s)</p></div></div>
      <div class="result-block"><h4>REMAINING ACCESS PATHS</h4><div class="path-list">${after.path_details.length ? after.path_details.map(pathHTML).join("") : '<div class="path-item">No valid permission path remains.</div>'}</div></div>
      <div class="result-block"><h4>AFTER-SIMULATION POLICIES</h4>${policyChips(after.applicable_policies)}</div><div class="result-explanation">${escapeHTML(after.explanation)}</div>
      <div class="integrity">✓ Input working copy unchanged: ${result.original_data_unchanged ? "Confirmed" : "Integrity check failed"}</div>`;
    notify("Simulation complete. The working copy and bundled JSON remain unchanged.");
  } catch (error) { notify(error.message, true); }
  finally { button.disabled = false; button.innerHTML = 'Run safe simulation <b>↗</b>'; }
}
function policyTable() {
  const query = $("#policy-search").value.trim().toLowerCase();
  const effect = $("#policy-effect").value, action = $("#policy-action").value;
  const filtered = state.policies.filter((p) => {
    const haystack = [subjectName(p.subject_type,p.subject_id),subjectName("resource",p.resource_id),p.action,p.effect,p.description,p.category].join(" ").toLowerCase();
    return (!query || haystack.includes(query)) && (effect === "all" || p.effect === effect) && (action === "all" || p.action === action);
  });
  $("#policy-visible").textContent = `${filtered.length} of ${state.policies.length} rules`;
  $("#policy-rows").innerHTML = filtered.map((p) => `<tr><td>${escapeHTML(subjectName(p.subject_type,p.subject_id))}<br><span class="muted-small">${p.subject_type === "group" ? "Team / group rule" : "Person-specific rule"}</span></td><td>${escapeHTML(subjectName("resource",p.resource_id))}</td><td>${escapeHTML(p.action)}</td><td><span class="effect-pill ${p.effect}">${escapeHTML(p.effect)}</span></td><td>${escapeHTML(p.description)}<br><span class="muted-small">${escapeHTML(p.category || "Explicit rule")}</span></td></tr>`).join("");
}
function renderPolicies() {
  const allows = state.policies.filter((p) => p.effect === "allow").length;
  $("#policy-total").textContent = state.policies.length; $("#policy-allows").textContent = allows;
  $("#policy-denies").textContent = state.policies.length - allows; policyTable();
}
function displayRecords(kind) {
  const records = state[kind] || [];
  if (kind === "users") return { columns: ["Person", "Department", "Role"], rows: records.map((r) => [r.name, r.department, r.title]) };
  if (kind === "groups") return { columns: ["Team / group", "Department"], rows: records.map((r) => [r.name, r.department]) };
  if (kind === "resources") return { columns: ["Protected resource", "Department", "Sensitivity"], rows: records.map((r) => [r.name, r.department, r.sensitivity]) };
  if (kind === "memberships") return { columns: ["Member", "Relationship", "Team / group"], rows: records.map((r) => [subjectName(r.member_type, r.member_id), r.member_type === "user" ? "Member of" : "Nested inside", subjectName("group", r.group_id)]) };
  return { columns: ["Granted to", "Recipient type", "Resource", "Action"], rows: records.map((r) => [subjectName(r.subject_type, r.subject_id), r.subject_type === "group" ? "Team / group" : "Person", subjectName("resource", r.resource_id), r.action]) };
}
function renderData() {
  const kind = $("#data-kind").value, data = displayRecords(kind);
  const q = $("#data-search").value.trim().toLowerCase();
  const visible = data.rows.filter((row) => !q || row.join(" ").toLowerCase().includes(q));
  $("#data-head").innerHTML = `<tr>${data.columns.map((column) => `<th>${escapeHTML(column)}</th>`).join("")}</tr>`;
  $("#data-rows").innerHTML = visible.map((row) => `<tr>${row.map((value) => `<td>${escapeHTML(value ?? "—")}</td>`).join("")}</tr>`).join("");
  $("#data-count").textContent = `${visible.length} of ${data.rows.length} shown`;
}
function graphStyles() {
  return [
    { selector: "node", style: { "label": "data(label)", "font-family": "Segoe UI, Arial", "font-size": 10, "font-weight": 700, "color": "#34415e", "text-valign": "center", "text-halign": "center", "width": "label", "height": 42, "padding": "14px", "border-width": 1.5, "border-color": "#ffffff", "text-wrap": "wrap", "text-max-width": 125, "background-opacity": .82 } },
    { selector: 'node[type="user"]', style: { "shape": "round-rectangle", "background-color": "#99a9e7", "color": "#ffffff", "border-color": "#ffffff", "border-width": 2 } },
    { selector: 'node[type="group"]', style: { "shape": "round-rectangle", "background-color": "#d4dcf8", "color": "#34415e", "border-color": "#94a4df" } },
    { selector: 'node[type="resource"]', style: { "shape": "barrel", "background-color": "#7584a4", "color": "#ffffff", "border-color": "#ffffff" } },
    { selector: "edge", style: { "curve-style": "bezier", "width": 1.5, "line-color": "#a49d89", "target-arrow-color": "#a49d89", "target-arrow-shape": "triangle", "arrow-scale": .8, "label": "data(label)", "font-size": 7, "font-family": "Segoe UI, Arial", "color": "#6b6659", "text-background-color": "#fffdf4", "text-background-opacity": .88, "text-background-padding": 2, "text-rotation": "autorotate" } },
    { selector: 'edge[type="membership"]', style: { "line-style": "dashed", "line-color": "#9aa5c0", "target-arrow-color": "#9aa5c0", "label": "MEMBER" } },
    { selector: 'edge[type="permission"][action="read"]', style: { "line-color": "#5d91aa", "target-arrow-color": "#5d91aa", "label": "READ" } },
    { selector: 'edge[type="permission"][action="write"]', style: { "line-color": "#867fc0", "target-arrow-color": "#867fc0", "label": "WRITE" } },
    { selector: 'edge[type="permission"][action="admin"]', style: { "line-color": "#74819a", "target-arrow-color": "#74819a", "label": "ADMIN" } },
    { selector: ".dimmed", style: { "opacity": .12 } },
    { selector: ".path-highlight", style: { "opacity": 1, "z-index": 999, "border-width": 4, "border-color": "#788bd4", "line-color": "#788bd4", "target-arrow-color": "#788bd4" } },
    { selector: ".search-hit", style: { "border-width": 5, "border-color": "#58a06d", "z-index": 999 } }
  ];
}
function applyGraphMood() {
  if (!state.cy) return;
  const mood = document.body.dataset.accessState || "neutral";
  const palette = mood === "blocked" ? {
    user: ["#e7a7b1", "#702a39", "#c44b5c"], group: ["#f5d8dd", "#6f3440", "#dc9aa5"], resource: ["#a83e51", "#ffffff", "#8e2e40"], path: "#c63850",
  } : (mood === "allowed" || mood === "unclassified") ? {
    user: ["#90d2ae", "#245c42", "#55ae7e"], group: ["#d7f1e1", "#285f45", "#8bceaa"], resource: ["#438b66", "#ffffff", "#337451"], path: "#239663",
  } : {
    user: ["#b5c1ef", "#34415e", "#8799db"], group: ["#e2e8fb", "#34415e", "#a6b3e4"], resource: ["#8290ad", "#ffffff", "#6c7a98"], path: "#7185d0",
  };
  state.cy.batch(() => {
    ["user", "group", "resource"].forEach((type) => {
      const [fill, text, border] = palette[type];
      state.cy.nodes().filter((node) => node.data("type") === type).style({
        "background-color": fill, "background-opacity": .86, "color": text,
        "border-color": border, "border-width": 2,
      });
    });
    const highlightedNodes = state.cy.nodes(".path-highlight");
    highlightedNodes.style({ "border-color": palette.path, "shadow-color": palette.path, "shadow-blur": 14, "shadow-opacity": .35 });
    state.cy.edges(".path-highlight").style({ "line-color": palette.path, "target-arrow-color": palette.path, "width": 4 });
  });
}
function initGraph(graph) {
  state.graph = graph;
  if (state.cy) state.cy.destroy();
  state.cy = cytoscape({ container: $("#cy"), elements: [...graph.nodes, ...graph.edges], style: graphStyles(), layout: { name: "cose", animate: false, fit: true, padding: 45, nodeRepulsion: 9000, idealEdgeLength: 125, edgeElasticity: 90, gravity: .22, numIter: 850, componentSpacing: 100 } });
  applyGraphMood();
  state.cy.on("tap", "node", (event) => inspectNode(event.target));
  $("#graph-count").textContent = `${graph.counts.nodes} nodes · ${graph.counts.edges} edges`;
  filterGraph();
}
function filterGraph() {
  if (!state.cy) return;
  const action = $("#graph-action").value, resource = $("#graph-resource").value, focusUser = $("#graph-user").value;
  let visibleNodes = null;
  if (focusUser !== "all") {
    const reachable = new Set([focusUser]);
    let changed = true;
    while (changed) {
      changed = false;
      state.memberships.forEach((membership) => {
        if (reachable.has(membership.member_id) && !reachable.has(membership.group_id)) {
          reachable.add(membership.group_id); changed = true;
        }
      });
    }
    const subjects = reachable;
    visibleNodes = new Set(reachable);
    state.permissions.forEach((permission) => {
      if (subjects.has(permission.subject_id) && (action === "all" || permission.action === action) &&
          (resource === "all" || permission.resource_id === resource)) {
        visibleNodes.add(permission.resource_id);
      }
    });
    if (resource !== "all") visibleNodes.add(resource);
  }
  state.cy.batch(() => {
    state.cy.nodes().forEach((node) => node.style("display", !visibleNodes || visibleNodes.has(node.id()) ? "element" : "none"));
    state.cy.edges().forEach((edge) => {
      const d = edge.data();
      let visible;
      if (d.type === "membership") {
        visible = !visibleNodes || (visibleNodes.has(d.source) && visibleNodes.has(d.target));
      } else {
        visible = (action === "all" || d.action === action) && (resource === "all" || d.target === resource) &&
          (!visibleNodes || visibleNodes.has(d.source));
      }
      edge.style("display", visible ? "element" : "none");
    });
  });
  const visible = state.cy.elements().filter((element) => element.style("display") !== "none");
  const visibleEdges = visible.edges().length;
  const visibleNodesCount = visible.nodes().length;
  $("#graph-count").textContent = `${visibleNodesCount} items · ${visibleEdges} connections${focusUser === "all" ? "" : ` · story for ${subjectName("user", focusUser)}`}`;
  if (focusUser !== "all" && visibleNodesCount) {
    visible.layout({ name: "breadthfirst", directed: true, roots: state.cy.getElementById(focusUser), padding: 38, spacingFactor: 1.35, avoidOverlap: true, animate: false }).run();
    state.cy.fit(visible, 38);
  } else {
    state.cy.fit(visible, 40);
  }
}
function inspectNode(node) {
  const data = node.data(), connected = node.connectedEdges();
  const outgoing = connected.filter((e) => e.data("source") === data.id).length;
  const incoming = connected.length - outgoing;
  $("#node-inspector").innerHTML = `<span class="eyebrow">NODE DETAILS</span><h3>${escapeHTML(data.label)}</h3><span class="inspector-tag">${data.type === "user" ? "PERSON" : data.type === "group" ? "TEAM / GROUP" : "RESOURCE"}</span><dl><dt>Department</dt><dd>${escapeHTML(data.department || "—")}</dd><dt>Connected</dt><dd>${connected.length} relationships</dd><dt>Outgoing</dt><dd>${outgoing}</dd><dt>Incoming</dt><dd>${incoming}</dd></dl>`;
}
window.highlightAnalysis = function(result) {
  if (!state.cy) return;
  setCascade("graphUser", result.user_id);
  setCascade("graphResource", result.resource_id);
  $("#graph-action").value = result.action;
  filterGraph();
  state.cy.elements().removeClass("path-highlight dimmed search-hit").addClass("dimmed");
  const highlighted = state.cy.collection();
  (result.path_details || []).forEach((detail) => {
    detail.nodes.forEach((id) => { const element = state.cy.getElementById(id); if (element.length) highlighted.merge(element); });
    [...(detail.membership_ids || []), detail.permission_id].forEach((id) => { const edge = state.cy.getElementById(id); if (edge.length) highlighted.merge(edge); });
  });
  highlighted.removeClass("dimmed").addClass("path-highlight");
  applyGraphMood();
  setPage("graph"); if (highlighted.length) state.cy.fit(highlighted, 70);
};
async function loadAll() {
  const baseline = await api("/api/environment");
  state.baseEnvironment = JSON.parse(JSON.stringify(baseline));
  let working = JSON.parse(JSON.stringify(baseline)), validation;
  const saved = localStorage.getItem("accesstrace.environment.draft.v1");
  if (saved) {
    try {
      working = JSON.parse(saved);
      validation = await api("/api/environment/validate", { method:"POST", body:JSON.stringify({environment:working}) });
    } catch (error) {
      working = JSON.parse(JSON.stringify(baseline)); localStorage.removeItem("accesstrace.environment.draft.v1");
      notify(`Saved workspace could not be loaded and was reset: ${friendlyWorkspaceError(error.message)}`, true);
    }
  }
  if (!validation) validation = await api("/api/environment/validate", { method:"POST", body:JSON.stringify({environment:working}) });
  state.environment = working;
  const data = working.data;
  Object.assign(state, { summary:validation.summary, users:data.users, groups:data.groups, resources:data.resources,
    memberships:data.memberships, permissions:data.permissions, policies:working.policies.policies,
    draftActive:JSON.stringify(working)!==JSON.stringify(state.baseEnvironment) });
  renderOverview(); populateForms(); renderPolicies(); renderData(); renderScenarios(); renderBuilderChanges(); renderEditManager();
  const addedUsers=data.users.filter(user=>!state.baseEnvironment.data.users.some(base=>base.id===user.id));
  const addedResources=data.resources.filter(resource=>!state.baseEnvironment.data.resources.some(base=>base.id===resource.id));
  if(addedUsers.length) ["anUser","simUser","scenarioUser","graphUser"].forEach(key=>setCascade(key,addedUsers[addedUsers.length-1].id));
  if(addedResources.length) ["anResource","simResource","scenarioResource","graphResource"].forEach(key=>setCascade(key,addedResources[addedResources.length-1].id));
  const graph = await api("/api/graph", { method:"POST", body:JSON.stringify({environment:working}) });
  initGraph(graph);
  $("#api-led").classList.add("good"); $("#api-label").textContent = "Local workspace connected";
}

document.querySelectorAll("[data-page]").forEach((button) => button.addEventListener("click", (event) => { event.preventDefault(); setPage(button.dataset.page); }));
document.querySelectorAll("[data-go]").forEach((button) => button.addEventListener("click", () => setPage(button.dataset.go)));
$("#analyze-form").addEventListener("submit", runAnalysis);
$("#scenario-form").addEventListener("submit", runScenarioCheck);
$("#simulate-form").addEventListener("submit", runSimulation);
$("#add-person-form").addEventListener("submit", addPerson);
$("#add-group-form").addEventListener("submit", addGroup);
$("#add-resource-form").addEventListener("submit", addResource);
$("#add-membership-form").addEventListener("submit", addMembership);
$("#add-permission-form").addEventListener("submit", addPermission);
$("#add-policy-form").addEventListener("submit", addPolicy);
$("#edit-kind").addEventListener("change", renderEditManager);
$("#edit-record").addEventListener("change", renderEditFields);
$("#edit-record-form").addEventListener("submit", saveEditedRecord);
$("#delete-record").addEventListener("click", deleteEditedRecord);
$("#edit-fields").addEventListener("change", (event) => { const field=event.target.dataset.editField; if (["member_type","subject_type"].includes(field)) renderEditFields({[field]:event.target.value}); });
$("#new-member-type").addEventListener("change", updateBuilderSelects);
$("#new-permission-type").addEventListener("change", updateBuilderSelects);
$("#new-policy-type").addEventListener("change", updateBuilderSelects);
$("#builder-reset").addEventListener("click", resetWorkingCopy);
$("#sim-change").addEventListener("change", updateSimulationTargets);
$("#sim-user").addEventListener("change", updateSimulationTargets);
$("#sim-resource").addEventListener("change", updateSimulationTargets);
$("#sim-action").addEventListener("change", updateSimulationTargets);
$("#policy-search").addEventListener("input", policyTable);
$("#policy-effect").addEventListener("change", policyTable);
$("#policy-action").addEventListener("change", policyTable);
$("#data-kind").addEventListener("change", renderData);
$("#data-search").addEventListener("input", renderData);
$("#graph-user").addEventListener("change", filterGraph);
$("#graph-action").addEventListener("change", filterGraph);
$("#graph-resource").addEventListener("change", filterGraph);
$("#graph-fit").addEventListener("click", () => state.cy?.fit(undefined, 45));
$("#graph-reset").addEventListener("click", () => { state.cy?.elements().removeClass("path-highlight dimmed search-hit"); filterGraph(); });
$("#graph-search").addEventListener("input", (event) => {
  if (!state.cy) return;
  const q = event.target.value.trim().toLowerCase();
  state.cy.nodes().removeClass("search-hit");
  if (!q) return;
  const hits = state.cy.nodes().filter((node) => String(node.data("label")).toLowerCase().includes(q));
  hits.addClass("search-hit"); if (hits.length) state.cy.fit(hits, 90);
});
$("#run-reference").addEventListener("click", () => {
  setPage("analyze"); setCascade("anUser", "U001"); setCascade("anResource", "R001"); $("#an-action").value = "write";
  $("#analyze-form").requestSubmit();
});
loadAll().catch((error) => { $("#api-led").classList.add("bad"); $("#api-label").textContent = "API unavailable"; notify(`Could not load the sample environment: ${error.message}`, true); });
