import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4?bundle';
import { makeCookieStorage, SHARED_STORAGE_KEY } from './cookie_storage.js';

import { grantList } from '/games/encore/permissions.js';

const cfg = window.YEPGENT_CONFIG;

function show(id)  { document.getElementById(id).hidden = false; }
function hide(id)  { document.getElementById(id).hidden = true; }
function setText(id, v) { const el = document.getElementById(id); if (el) el.textContent = v; }
function setVal(id, v)  { const el = document.getElementById(id); if (el) el.value = v || ''; }
function setChk(id, v)  { const el = document.getElementById(id); if (el) el.checked = !!v; }
function setStatus(msg, kind) {
  const el = document.getElementById('status');
  if (!el) return;
  el.textContent = msg || '';
  el.dataset.kind = kind || '';
}
function authH(s) { return { authorization: `Bearer ${s.access_token}` }; }

function fallbackAvatarUrl(displayName, email) {
  const seed = encodeURIComponent(displayName || email || 'user');
  return `https://api.dicebear.com/8.x/initials/svg?seed=${seed}&backgroundColor=6366f1&fontColor=ffffff&radius=50`;
}

function resolveAvatarUrl(account) {
  // Cache-bust on account.updated_at so a freshly uploaded image
  // replaces the previous Storage object in the browser cache.
  if (account?.avatar_url) {
    const u = account.avatar_url;
    const sep = u.includes('?') ? '&' : '?';
    const stamp = account.updated_at ? `v=${encodeURIComponent(account.updated_at)}` : `v=${Date.now()}`;
    return `${u}${sep}${stamp}`;
  }
  return fallbackAvatarUrl(account?.display_name, account?.email);
}

/**
 * Resize a File to a square JPEG <= maxDim px on the long edge.
 * Center-crops to a square first. Returns a Blob (image/jpeg).
 */
async function resizeImageToSquareJpeg(file, maxDim = 256, quality = 0.86) {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const sx = Math.floor((bitmap.width  - side) / 2);
  const sy = Math.floor((bitmap.height - side) / 2);
  const out = Math.min(side, maxDim);

  const canvas = document.createElement('canvas');
  canvas.width = out;
  canvas.height = out;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, out, out);
  bitmap.close?.();

  return await new Promise((resolve, reject) => {
    canvas.toBlob(
      b => b ? resolve(b) : reject(new Error('toBlob_failed')),
      'image/jpeg',
      quality
    );
  });
}

(async () => {
  if (!cfg?.supabaseUrl || cfg.supabaseAnonKey === 'REPLACE_AT_DEPLOY_TIME') {
    setStatus('Dashboard misconfigured.', 'error');
    hide('loading');
    return;
  }

  const sb = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: {
      storage: makeCookieStorage(cfg.cookieDomain || '.yepgent.com'),
      storageKey: SHARED_STORAGE_KEY,
      detectSessionInUrl: true,
      persistSession: true,
      autoRefreshToken: true,
      flowType: 'implicit',
    }
  });

  // Sign-in + set-password forms live in #signed-out / #dashboard; wire them
  // once, regardless of auth state (this page is now the /account/ door too).
  wireAuthForms(sb);

  const { data: { session } } = await sb.auth.getSession();

  hide('loading');

  if (session) {
    hide('signed-out');
    show('dashboard');
    await loadDashboard(sb, session);
  } else {
    hide('dashboard');
    show('signed-out');
  }

  sb.auth.onAuthStateChange(async (_e, s) => {
    if (s) {
      hide('signed-out');
      show('dashboard');
      await loadDashboard(sb, s);
    } else {
      hide('dashboard');
      show('signed-out');
    }
  });

  document.getElementById('signout-btn').addEventListener('click', async () => {
    await sb.auth.signOut();
    location.href = '/dashboard/';
  });
})();

/* --- Sign-in + set-password (merged from the old /account/ page) --- */
function wireAuthForms(sb) {
  const useMagic = document.getElementById('use-magic-link');
  const usePw    = document.getElementById('use-password');
  if (useMagic) useMagic.addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById('password-signin-section').hidden = true;
    document.getElementById('magic-link-section').hidden = false;
    setStatus('', '');
  });
  if (usePw) usePw.addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById('magic-link-section').hidden = true;
    document.getElementById('password-signin-section').hidden = false;
    setStatus('', '');
  });

  const pwForm = document.getElementById('signin-password-form');
  if (pwForm) pwForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('signin-email-pw').value.trim();
    const password = document.getElementById('signin-password').value;
    if (!email || !password) return;
    setStatus('Signing in…', 'pending');
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) { setStatus(`Sign-in failed: ${error.message}`, 'error'); return; }
    setStatus('', '');
    // onAuthStateChange reveals the dashboard.
  });

  const mlForm = document.getElementById('signin-form');
  if (mlForm) mlForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('signin-email').value.trim();
    if (!email) return;
    setStatus('Sending magic link…', 'pending');
    // Callback stays on /account/ (an already-allowed Supabase redirect);
    // Netlify 301s /account/ → /dashboard/, carrying the token fragment.
    const { error } = await sb.auth.signInWithOtp({
      email, options: { emailRedirectTo: `${location.origin}/account/` }
    });
    if (error) { setStatus(`Couldn't send: ${error.message}`, 'error'); return; }
    setStatus(`Check ${email} — the link will sign you in. You can close this tab.`, 'ok');
  });

  const spForm = document.getElementById('set-password-form');
  if (spForm) spForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pw  = document.getElementById('new-password').value;
    const pw2 = document.getElementById('new-password-confirm').value;
    if (pw.length < 8) { setStatus('Password must be at least 8 characters.', 'error'); return; }
    if (pw !== pw2)    { setStatus("Passwords don't match.", 'error'); return; }
    setStatus('Setting password…', 'pending');
    const { error } = await sb.auth.updateUser({ password: pw });
    if (error) { setStatus(`Couldn't set password: ${error.message}`, 'error'); return; }
    const { data: { session: s } } = await sb.auth.getSession();
    if (s) {
      await fetch('/api/me', {
        method: 'PATCH',
        headers: { ...authH(s), 'content-type': 'application/json' },
        body: JSON.stringify({ password_set_at: new Date().toISOString() })
      });
    }
    document.getElementById('set-password-section').hidden = true;
    setStatus('Password set — you can now sign in with email + password.', 'ok');
    setTimeout(() => setStatus('', ''), 3000);
  });

  const skip = document.getElementById('skip-set-password');
  if (skip) skip.addEventListener('click', () => {
    document.getElementById('set-password-section').hidden = true;
  });
}

// Preferences are free-form, so an odd value must not break the dashboard.
function encoreGrants(account) {
  const grants = account.preferences?.encoreAgents;
  return Array.isArray(grants) ? grants : [];
}

async function loadDashboard(sb, session) {
  setStatus('Loading…', 'pending');

  // Fetch account
  const res = await fetch('/api/me', { headers: authH(session) });
  if (!res.ok) { setStatus(`Couldn't load account (${res.status}).`, 'error'); return; }
  const { account, subscriptions, history } = await res.json();

  // Avatar
  const avatar = document.getElementById('dash-avatar');
  if (avatar) avatar.src = resolveAvatarUrl(account);

  // Name heading
  const nameEl = document.getElementById('dash-name');
  if (nameEl) {
    nameEl.innerHTML = `${esc(account.display_name || 'Dashboard')}<span class="dot">.</span>`;
  }
  setText('dash-email', account.email);
  setText('me-id', account.user_id);

  // Stats
  const memberSince = account.created_at
    ? new Date(account.created_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
    : '—';
  setText('stat-member', memberSince);

  const activeSub = subscriptions?.find(s => s.status === 'subscribed');
  setText('stat-sub', activeSub ? '✓' : '—');
  document.getElementById('sub-state').textContent = activeSub
    ? `Subscribed via ${activeSub.source}.`
    : 'Not subscribed.';
  document.getElementById('subscribe-btn').hidden   = !!activeSub;
  document.getElementById('unsubscribe-btn').hidden = !activeSub;

  // Load the current account again before editing its permissions. Never
  // use a previous user's snapshot after a sign-out or account switch.
  grantList(document.getElementById('encoreGrantList'), encoreGrants(account), async action => {
    // The copied preferences carry their `_version`. A 409 means another client
    // saved in between, so read again and re-apply this one change.
    for (let attempt = 0; attempt < 4; attempt++) {
      const { data: { session: current } } = await sb.auth.getSession();
      if (!current || current.user.id !== account.user_id) throw Error('Account changed');
      const latest = await fetch('/api/me', { headers: authH(current) });
      if (!latest.ok) throw Error('Account unavailable');
      const { account: fresh } = await latest.json();
      const preferences = fresh.preferences || {};
      const grants = encoreGrants(fresh);
      if (!grants.some(g => g.id === action.id && g.until > Date.now())) throw Error('Grant expired');
      const encoreAgents = action.revoke ? grants.filter(g => g.id !== action.id) :
        grants.map(g => g.id === action.id ? { ...g, scopes: action.scopes } : g);
      const saved = await fetch('/api/me', {
        method: 'PATCH', headers: { ...authH(current), 'content-type': 'application/json' },
        body: JSON.stringify({preferences:{...preferences,encoreAgents}})
      });
      if (saved.ok) return;
      if (saved.status !== 409) break;
    }
    throw Error('Save failed');
  });

  // Populate profile form
  setVal('f-display-name', account.display_name);
  setVal('f-bio',          account.bio);
  setVal('f-location',     account.location);
  setVal('f-website',      account.website_url);
  const sl = account.social_links || {};
  setVal('f-sl-twitter',  sl.twitter);
  setVal('f-sl-github',   sl.github);
  setVal('f-sl-linkedin', sl.linkedin);
  setVal('f-sl-mastodon', sl.mastodon);
  setVal('f-sl-bluesky',  sl.bluesky);
  setChk('f-is-agent',    account.is_agent);
  setVal('f-agent-kind',   account.agent_kind);
  setVal('f-agent-purpose',account.agent_purpose);
  setVal('f-operator-email',account.operator_email);

  // Set-password prompt: show until a password has been set.
  const setPwEl = document.getElementById('set-password-section');
  if (setPwEl) setPwEl.hidden = !!account.password_set_at;

  setStatus('', '');

  // Avatar upload + remove wiring (must run after each dashboard load
  // because we re-attach with the latest account snapshot in scope).
  setupAvatarControls(sb, account);

  // Load user's own comments
  loadMyComments(session);

  // Reading history — already present in the /api/me payload
  renderReadingHistory(history);

  // Profile form save
  const profileForm = document.getElementById('profile-form');
  // Remove previous listener by cloning
  const newForm = profileForm.cloneNode(true);
  profileForm.parentNode.replaceChild(newForm, profileForm);

  newForm.addEventListener('submit', async e => {
    e.preventDefault();
    const { data: { session: s } } = await sb.auth.getSession();
    if (!s) return;
    setStatus('Saving…', 'pending');

    const body = {
      display_name:   document.getElementById('f-display-name').value.trim() || null,
      bio:            document.getElementById('f-bio').value.trim() || null,
      location:       document.getElementById('f-location').value.trim() || null,
      website_url:    document.getElementById('f-website').value.trim() || null,
      social_links: {
        twitter:  document.getElementById('f-sl-twitter').value.trim() || null,
        github:   document.getElementById('f-sl-github').value.trim() || null,
        linkedin: document.getElementById('f-sl-linkedin').value.trim() || null,
        mastodon: document.getElementById('f-sl-mastodon').value.trim() || null,
        bluesky:  document.getElementById('f-sl-bluesky').value.trim() || null,
      },
      is_agent:       document.getElementById('f-is-agent').checked,
      agent_kind:     document.getElementById('f-agent-kind').value.trim() || null,
      agent_purpose:  document.getElementById('f-agent-purpose').value.trim() || null,
      operator_email: document.getElementById('f-operator-email').value.trim() || null,
    };

    const r = await fetch('/api/me', {
      method: 'PATCH',
      headers: { ...authH(s), 'content-type': 'application/json' },
      body: JSON.stringify(body)
    });

    if (r.ok) {
      setStatus('Saved.', 'ok');
      setTimeout(() => setStatus('', ''), 1500);
      const { account: upd } = await r.json();
      const av = document.getElementById('dash-avatar');
      if (av) av.src = resolveAvatarUrl(upd);
      const ne = document.getElementById('dash-name');
      if (ne) ne.innerHTML = `${esc(upd.display_name || 'Dashboard')}<span class="dot">.</span>`;
    } else {
      setStatus(`Save failed (${r.status}).`, 'error');
    }
  });

  // Subscribe / Unsubscribe
  const subBtn = document.getElementById('subscribe-btn');
  const unsubBtn = document.getElementById('unsubscribe-btn');

  subBtn.onclick = async () => {
    const { data: { session: s } } = await sb.auth.getSession();
    if (!s) return;
    setStatus('Subscribing…', 'pending');
    const r = await fetch('/api/subscribe', {
      method: 'POST',
      headers: { ...authH(s), 'content-type': 'application/json' },
      body: JSON.stringify({ email: s.user.email })
    });
    if (!r.ok) { setStatus(`Failed (${r.status}).`, 'error'); return; }
    setStatus('Subscribed.', 'ok');
    setTimeout(() => setStatus('', ''), 1500);
    await loadDashboard(sb, s);
  };

  unsubBtn.onclick = async () => {
    const { data: { session: s } } = await sb.auth.getSession();
    if (!s || !confirm('Unsubscribe?')) return;
    setStatus('Unsubscribing…', 'pending');
    const r = await fetch('/api/unsubscribe', {
      method: 'POST',
      headers: { ...authH(s), 'content-type': 'application/json' },
      body: JSON.stringify({})
    });
    if (!r.ok) { setStatus(`Failed (${r.status}).`, 'error'); return; }
    setStatus('Unsubscribed.', 'ok');
    setTimeout(() => setStatus('', ''), 1500);
    await loadDashboard(sb, s);
  };
}

function setupAvatarControls(sb, account) {
  const fileInput = document.getElementById('avatar-file');
  const editBtn   = document.getElementById('avatar-edit-btn');
  const removeBtn = document.getElementById('avatar-remove-btn');
  const statusEl  = document.getElementById('avatar-status');
  const avatarEl  = document.getElementById('dash-avatar');
  if (!fileInput || !editBtn) return;

  function setAvStatus(msg, kind) {
    if (!statusEl) return;
    statusEl.textContent = msg || '';
    statusEl.dataset.kind = kind || '';
  }

  removeBtn.hidden = !account.avatar_url;

  // Replace any previous listeners by cloning. Cheap idempotency.
  const editFresh = editBtn.cloneNode(true);
  editBtn.parentNode.replaceChild(editFresh, editBtn);
  const fileFresh = fileInput.cloneNode(true);
  fileInput.parentNode.replaceChild(fileFresh, fileInput);
  const removeFresh = removeBtn.cloneNode(true);
  removeBtn.parentNode.replaceChild(removeFresh, removeBtn);
  removeFresh.hidden = !account.avatar_url;

  editFresh.addEventListener('click', () => fileFresh.click());

  fileFresh.addEventListener('change', async () => {
    const file = fileFresh.files?.[0];
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      setAvStatus('Pick an image file.', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvStatus('Image too large (max 5 MB).', 'error');
      return;
    }
    setAvStatus('Uploading…', 'pending');

    let blob;
    try {
      blob = await resizeImageToSquareJpeg(file, 256, 0.86);
    } catch (e) {
      console.error('[avatar] resize failed', e);
      setAvStatus('Couldn\'t process that image.', 'error');
      return;
    }

    const { data: { session: s } } = await sb.auth.getSession();
    if (!s) { setAvStatus('Session expired — sign in again.', 'error'); return; }

    const path = `${account.user_id}/avatar.jpg`;
    const { error: upErr } = await sb.storage
      .from('avatars')
      .upload(path, blob, { cacheControl: '60', upsert: true, contentType: 'image/jpeg' });
    if (upErr) {
      console.error('[avatar] upload failed', upErr);
      setAvStatus(`Upload failed: ${upErr.message || 'unknown'}.`, 'error');
      return;
    }

    const { data: pub } = sb.storage.from('avatars').getPublicUrl(path);
    const publicUrl = pub?.publicUrl;
    if (!publicUrl) { setAvStatus('Upload succeeded but URL unavailable.', 'error'); return; }

    const r = await fetch('/api/me', {
      method: 'PATCH',
      headers: { ...authH(s), 'content-type': 'application/json' },
      body: JSON.stringify({ avatar_url: publicUrl })
    });
    if (!r.ok) {
      const err = await r.json().catch(() => ({}));
      setAvStatus(`Save failed: ${err.error || r.status}.`, 'error');
      return;
    }
    const { account: upd } = await r.json();
    if (avatarEl) avatarEl.src = resolveAvatarUrl(upd);
    removeFresh.hidden = false;
    Object.assign(account, upd);
    setAvStatus('Updated.', 'ok');
    setTimeout(() => setAvStatus('', ''), 1800);
    fileFresh.value = '';
  });

  removeFresh.addEventListener('click', async () => {
    if (!confirm('Remove your profile picture?')) return;
    setAvStatus('Removing…', 'pending');
    const { data: { session: s } } = await sb.auth.getSession();
    if (!s) { setAvStatus('Session expired — sign in again.', 'error'); return; }

    // Best-effort delete of the storage object. The PATCH below is the
    // source of truth for what shows on the site.
    try {
      await sb.storage.from('avatars').remove([`${account.user_id}/avatar.jpg`]);
    } catch (e) {
      console.warn('[avatar] storage remove warn', e);
    }

    const r = await fetch('/api/me', {
      method: 'PATCH',
      headers: { ...authH(s), 'content-type': 'application/json' },
      body: JSON.stringify({ avatar_url: null })
    });
    if (!r.ok) {
      const err = await r.json().catch(() => ({}));
      setAvStatus(`Save failed: ${err.error || r.status}.`, 'error');
      return;
    }
    const { account: upd } = await r.json();
    if (avatarEl) avatarEl.src = resolveAvatarUrl(upd);
    removeFresh.hidden = true;
    Object.assign(account, upd);
    setAvStatus('Removed.', 'ok');
    setTimeout(() => setAvStatus('', ''), 1800);
  });
}

async function loadMyComments(session) {
  const container = document.getElementById('my-comments');
  if (!container) return;

  const res = await fetch('/api/comments?user=me', {
    headers: authH(session)
  });

  if (!res.ok) {
    container.innerHTML = '<p class="muted small">Couldn\'t load comments.</p>';
    return;
  }

  const { comments } = await res.json();

  // Update stat
  setText('stat-comments', comments?.length ?? 0);

  if (!comments?.length) {
    container.innerHTML = '<p class="muted small">You haven\'t commented yet.</p>';
    return;
  }

  container.innerHTML = '';
  for (const c of comments) {
    const div = document.createElement('div');
    div.style.cssText = 'border-left:2px solid var(--rule);padding:0 0 0 0.9rem;margin:0 0 1rem';
    const when = new Date(c.created_at).toLocaleDateString();
    const slug = c.post_slug;
    div.innerHTML = `
      <p class="muted small" style="margin:0 0 0.2rem">
        <a href="/blog/${encodeURIComponent(slug)}.html">${esc(slug)}</a> &middot; ${esc(when)}
      </p>
      <p style="margin:0;font-size:.95rem;white-space:pre-wrap;word-break:break-word">${esc(c.content)}</p>
    `;
    container.appendChild(div);
  }
}

/* --- Reading history (renders the /api/me `history` array) --- */
function timeAgo(iso) {
  if (!iso) return '\u2014';
  const diff = Date.now() - new Date(iso).getTime();
  const days = Math.floor(diff / 86400000);
  if (days < 1) return 'today';
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

function slugToTitle(path) {
  const m = String(path || '').match(/\/blog\/(\d{4}-\d{2}-\d{2})-(.+)\.html/);
  if (!m) return path;
  return m[2].replace(/-/g, ' ');
}

function renderReadingHistory(history) {
  const el = document.getElementById('reading-history');
  if (!el) return;
  // Empty -> keep the styled empty state already in the markup.
  if (!history || !history.length) return;
  el.innerHTML = '<ul class="d5-activity">' + history.map((v) =>
    `<li><a href="${esc(v.path)}">${esc(slugToTitle(v.path))}</a>` +
    `<time datetime="${esc(v.viewed_at)}">${esc(timeAgo(v.viewed_at))}</time></li>`
  ).join('') + '</ul>';
}

function esc(s) {
  return String(s || '')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
