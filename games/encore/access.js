import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4?bundle';
import { makeCookieStorage, SHARED_STORAGE_KEY } from '/js/cookie_storage.js';

const cfg = window.YEPGENT_CONFIG;
if (cfg?.supabaseUrl && cfg?.supabaseAnonKey) {
  const sb = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {auth:{
    storage:makeCookieStorage(cfg.cookieDomain || '.yepgent.com'),
    storageKey:SHARED_STORAGE_KEY,
    detectSessionInUrl:false,
    autoRefreshToken:true,
    persistSession:true
  }});
  const {data:{session}} = await sb.auth.getSession();
  if (session) {
    const result = await fetch('/api/me',{headers:{authorization:'Bearer '+session.access_token}});
    if (result.ok && (await result.json()).account?.user_id === session.user.id) {
      const planner = document.querySelector('.night');
      sb.auth.onAuthStateChange((event, next) => {
        if (!next || session.user.id !== next.user.id) location.reload();
      });
      await import('./planner.js');
      document.getElementById('account-required').hidden = true;
      planner.hidden = false;
    }
  }
}
