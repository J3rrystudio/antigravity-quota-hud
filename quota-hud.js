(() => {
  if (window.__AGY_CDP_QUOTA_HUD_INIT__) return;
  window.__AGY_CDP_QUOTA_HUD_INIT__ = true;

  const HUD_ID = "agy-cdp-quota-hud";
  const LEGACY_ID = "agy-usage-hud";
  const CACHE_KEY = "agy_cdp_quota_cache_v1";
  const SETTINGS_RE = /^(설정|Settings|설정 메뉴 열기|Open settings menu)$/i;

  let timer = 0;
  let cached = null;
  try {
    cached = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
  } catch {}

  function hideLegacy() {
    const el = document.getElementById(LEGACY_ID);
    if (el) el.style.display = "none";
  }

  function ringSvg(pct) {
    const r = 5.5;
    const c = 2 * Math.PI * r;
    const dash = (Math.max(0, Math.min(100, pct)) / 100) * c;
    const color = pct <= 15 ? "#f87171" : pct <= 35 ? "#fbbf24" : "#4ade80";
    return `<svg width="14" height="14" viewBox="0 0 16 16" style="flex-shrink:0;transform:rotate(-90deg)"><circle cx="8" cy="8" r="${r}" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="2"/><circle cx="8" cy="8" r="${r}" fill="none" stroke="${color}" stroke-width="2" stroke-dasharray="${dash.toFixed(2)} ${c.toFixed(2)}" stroke-linecap="round"/></svg>`;
  }

  function formatResetDiff(secStr) {
    const sec = Number(secStr);
    if (!sec || !Number.isFinite(sec)) return "";
    const diff = Math.max(0, Math.floor(sec - Date.now() / 1000));
    if (diff < 60) return "곧 초기화";
    const days = Math.floor(diff / 86400);
    const hours = Math.floor((diff % 86400) / 3600);
    const mins = Math.floor((diff % 3600) / 60);
    if (days > 0) return `${days}일 ${hours}시간 후 초기화`;
    if (hours > 0) return `${hours}시간 ${mins}분 후 초기화`;
    return `${mins}분 후 초기화`;
  }

  function settingsLabel(el) {
    const aria = (el.getAttribute && el.getAttribute("aria-label")) || "";
    const text = (el.textContent || "").replace(/\s+/g, " ").trim();
    return (aria || text).trim();
  }

  function findSidebar() {
    const byClass = document.querySelector(".bg-sidebar");
    if (byClass) return byClass;
    const nodes = document.querySelectorAll("button, a, [role='button'], [aria-label]");
    for (const el of nodes) {
      if (!SETTINGS_RE.test(settingsLabel(el))) continue;
      return (
        el.closest("aside, nav, [class*='sidebar'], [data-testid*='sidebar']") ||
        el.parentElement
      );
    }
    return null;
  }

  async function syncQuota() {
    try {
      const root = document.getElementById("root") || document.body?.firstElementChild;
      const fk = Object.keys(root || {}).find(
        (k) => k.startsWith("__reactContainer$") || k.startsWith("__reactFiber$")
      );
      if (!fk) return;
      const visited = new Set();
      const queue = [root[fk]];
      let svc = null;
      while (queue.length && visited.size < 4500) {
        const f = queue.shift();
        if (!f || visited.has(f)) continue;
        visited.add(f);
        const candidate = f.memoizedProps?.value?.core?.cloudCodeService;
        if (candidate && typeof candidate.retrieveUserQuotaSummary === "function") {
          svc = candidate;
          break;
        }
        if (f.child) queue.push(f.child);
        if (f.sibling) queue.push(f.sibling);
      }
      if (!svc) return;
      const out = await svc.retrieveUserQuotaSummary(false);
      const rawGroups = out?.response?.groups;
      if (!Array.isArray(rawGroups) || rawGroups.length === 0) return;
      const groups = rawGroups.map((g) => ({
        name: /Gemini/i.test(g.displayName)
          ? "Gemini 모델"
          : /Claude|GPT/i.test(g.displayName)
            ? "Claude 및 GPT 모델"
            : g.displayName || "모델",
        buckets: (g.buckets || []).map((b) => {
          const val = b.remaining?.case === "remainingFraction" ? Number(b.remaining.value) : 1;
          const pct = Math.max(0, Math.min(100, Math.round(val * 100)));
          const label =
            b.window === "weekly" || /Weekly/i.test(b.displayName) ? "주간 한도" : "5시간 한도";
          const resetSec = b.resetTime?.seconds ? String(b.resetTime.seconds) : "";
          return { label, pct, resetSec };
        }),
      }));
      cached = { groups, updatedAt: Date.now() };
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(cached));
      } catch {}
      render();
    } catch {}
  }

  function render() {
    const hud = document.getElementById(HUD_ID);
    if (!hud) return;
    if (!cached || !Array.isArray(cached.groups) || cached.groups.length === 0) {
      if (hud.getAttribute("data-agy-quota-hud") === "1") hud.style.display = "none";
      return;
    }
    hud.style.display = "flex";
    const blocks = cached.groups
      .map((g) => {
        const rows = g.buckets
          .map((b) => {
            const resetTxt = b.resetSec ? formatResetDiff(b.resetSec) : "";
            return `<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:1.5px 0;">
              <div style="min-width:0;display:flex;flex-direction:column;">
                <span style="font-size:11px;line-height:1.25;color:inherit;">${b.label}</span>
                ${resetTxt ? `<span style="font-size:10px;opacity:0.55;line-height:1.2;">${resetTxt}</span>` : ""}
              </div>
              <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
                <span style="font-size:11px;font-weight:500;">${b.pct}% 남음</span>
                ${ringSvg(b.pct)}
              </div>
            </div>`;
          })
          .join("");
        return `<div style="display:flex;flex-direction:column;gap:2px;margin-top:4px;">
          <div style="font-size:11px;font-weight:600;opacity:0.9;">${g.name}</div>
          ${rows}
        </div>`;
      })
      .join("");
    hud.innerHTML = `<div style="font-size:11px;font-weight:700;opacity:0.95;margin-bottom:2px;">사용량</div>${blocks}`;
  }

  function ensure() {
    hideLegacy();
    const existing = document.getElementById(HUD_ID);
    if (existing) {
      if (cached) render();
      return;
    }
    const sidebar = findSidebar();
    if (!sidebar) return;
    const footer = sidebar.lastElementChild;
    if (!footer) return;
    const hud = document.createElement("div");
    hud.id = HUD_ID;
    hud.setAttribute("data-agy-quota-hud", "1");
    hud.title = "클릭하여 Antigravity 사용량 새로고침";
    hud.style.cssText =
      "display:none;flex-direction:column;padding:8px 10px 4px 10px;cursor:pointer;user-select:none;";
    hud.addEventListener("click", () => syncQuota());
    sidebar.insertBefore(hud, footer);
    render();
  }

  const observer = new MutationObserver(() => ensure());
  function start() {
    if (!document.body) return;
    observer.observe(document.body, { childList: true, subtree: true });
    ensure();
    setTimeout(() => syncQuota(), 1400);
  }
  if (document.body) start();
  else window.addEventListener("DOMContentLoaded", start, { once: true });

  timer = setInterval(() => syncQuota(), 60 * 1000);

  window.__AGY_CDP_QUOTA_HUD_TEARDOWN__ = () => {
    observer.disconnect();
    if (timer) clearInterval(timer);
    document.getElementById(HUD_ID)?.remove();
    window.__AGY_CDP_QUOTA_HUD_INIT__ = false;
  };
})();
