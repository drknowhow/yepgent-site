// Shared between the Yepgent account dashboard and the Encore client.
const permissions = { draft: 'Draft event plans', read: 'View approved songs', suggest: 'Suggest songs for review' };

export function permissionFields(container, event, selected) {
  for (const [key, label] of Object.entries(permissions)) {
    if (!event && key !== 'draft') continue;
    const field = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.name = 'scopes';
    box.value = key;
    box.checked = selected.includes(key);
    field.append(box, document.createTextNode(label));
    container.append(field);
  }
}

export function grantList(container, grants, change) {
  container.replaceChildren();
  const now = Date.now();
  for (const grant of grants) {
    if (!grant?.id || !(grant.until > now) || !Array.isArray(grant.scopes)) continue;
    const row = document.createElement('form');
    row.className = 'encoreGrant';
    const heading = document.createElement('strong');
    heading.textContent = String(grant.name || 'Encore assistant');
    const summary = document.createElement('small');
    const statusLabel = grant.connected === undefined ? '' : grant.connected ? 'Connected · ' : 'Disconnected · ';
    summary.textContent = statusLabel + (grant.event || 'Planning only') + ' · Expires ' + new Date(grant.until).toLocaleTimeString();
    const fields = document.createElement('div');
    fields.className = 'encoreScopes';
    permissionFields(fields, grant.event, grant.scopes);
    const actions = document.createElement('div');
    actions.className = 'encoreActions';
    const save = document.createElement('button');
    save.type = 'submit';
    save.textContent = 'Save permissions';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Revoke';
    remove.className = 'danger';
    const status = document.createElement('small');
    status.setAttribute('role', 'status');
    actions.append(save, remove);
    row.append(heading, summary, fields, actions, status);
    container.append(row);
    const apply = async revoke => {
      const scopes = new FormData(row).getAll('scopes');
      save.disabled = remove.disabled = true;
      status.textContent = 'Saving…';
      try {
        await change({id:grant.id, scopes, revoke});
        if (revoke) {
          row.remove();
          if (!container.childElementCount) container.textContent = 'No authorized agents.';
        } else status.textContent = scopes.length ? 'Permissions saved.' : 'All access paused.';
      } catch {
        status.textContent = 'Could not save. Reload to check current access.';
      } finally { save.disabled = remove.disabled = false; }
    };
    row.onsubmit = e => {e.preventDefault(); apply(false);};
    remove.onclick = () => apply(true);
  }
  if (!container.childElementCount) container.textContent = 'No authorized agents.';
}
