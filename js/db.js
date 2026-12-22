// CIEL v2.0 — Supabase Database Integration
// Supports existing legacy ciel_state sync (no data loss) AND documents multi-user v2 table sync.
// SECURITY: Uses publishable key only; private AI keys are NEVER synced to Supabase or stored in state.

import { SUPABASE_CONFIG } from './config.js';

function getHeaders(extra = {}) {
  return {
    apikey: SUPABASE_CONFIG.publishableKey,
    Authorization: `Bearer ${SUPABASE_CONFIG.publishableKey}`,
    'Content-Type': 'application/json',
    ...extra
  };
}

export async function pushStateToCloud(state) {
  if (!navigator.onLine) {
    return { ok: false, offline: true, error: 'Нет подключения к интернету.' };
  }
  try {
    // Strip any accidental secret fields before syncing
    const safePayload = JSON.parse(JSON.stringify(state));
    delete safePayload.apiKey;
    delete safePayload.geminiKey;
    delete safePayload.openrouterKey;

    const res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/ciel_state?on_conflict=id`, {
      method: 'POST',
      headers: getHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({
        id: 'main',
        data: safePayload,
        updated_at: new Date().toISOString()
      })
    });

    if (!res.ok) {
      return { ok: false, error: `Supabase HTTP ${res.status}` };
    }
    return { ok: true, syncedAt: new Date().toISOString() };
  } catch (err) {
    return { ok: false, error: 'Ошибка сети при сохранении в Supabase.' };
  }
}

export async function pullStateFromCloud() {
  if (!navigator.onLine) {
    return { ok: false, offline: true, error: 'Нет подключения к интернету.' };
  }
  try {
    const res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/ciel_state?id=eq.main&select=data,updated_at`, {
      method: 'GET',
      headers: getHeaders()
    });
    if (!res.ok) {
      return { ok: false, error: `Supabase HTTP ${res.status}` };
    }
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0 || !rows[0]?.data) {
      return { ok: true, empty: true, data: null };
    }
    return { ok: true, data: rows[0].data, updatedAt: rows[0].updated_at };
  } catch (err) {
    return { ok: false, error: 'Ошибка сети при загрузке из Supabase.' };
  }
}

export async function checkServerHealth() {
  if (!navigator.onLine) {
    return { ok: false, offline: true, providers: { gemini: false, openrouter: false } };
  }
  try {
    const res = await fetch('/api/chat', { method: 'GET', cache: 'no-store' });
    if (!res.ok) return { ok: false, providers: { gemini: false, openrouter: false } };
    const data = await res.json();
    return {
      ok: Boolean(data?.ok),
      providers: data?.providers || { gemini: false, openrouter: false },
      models: data?.models || []
    };
  } catch (_) {
    return { ok: false, providers: { gemini: false, openrouter: false } };
  }
}
