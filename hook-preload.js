/* AGY_USAGE_HUD */
function installAgyUsageHud() {
    const ATTR = "data-agy-usage-hud";
    const ipc = electron_1.ipcRenderer;
    const SETTINGS_RE = /^(설정|Settings|설정 메뉴 열기|Open settings menu)$/i;
    let timer = 0;
    let last = null;
    const css = `
#agy-usage-hud{margin:0 0 8px;padding:0 10px 4px;font:11px/1.35 system-ui,-apple-system,sans-serif;color:inherit;user-select:none;pointer-events:none}
#agy-usage-hud *{box-sizing:border-box}
#agy-usage-hud .h{font-size:11px;font-weight:600;opacity:.9;margin:0 0 6px}
#agy-usage-hud .g{margin:0 0 6px}
#agy-usage-hud .gt{font-size:10px;font-weight:600;opacity:.75;margin:0 0 3px}
#agy-usage-hud .row{display:flex;align-items:center;gap:6px;margin:0 0 1px}
#agy-usage-hud .lab{flex:1;min-width:0;font-size:10px;opacity:.8}
#agy-usage-hud .pct{font-size:10px;font-variant-numeric:tabular-nums;white-space:nowrap}
#agy-usage-hud .reset{font-size:9px;opacity:.55;margin:0 0 3px 0}
#agy-usage-hud svg{flex:0 0 auto;display:block}
`;
    const L_KO = {
        usage: "사용량",
        gemini: "Gemini 모델",
        claude: "Claude 및 GPT 모델",
        weekly: "주간 한도",
        fiveh: "5시간 한도",
        left: "% 남음",
        loading: "불러오는 중",
        fail: "사용량을 아직 못 불러옴",
        reset: (d, h, m) => d > 0 ? d + "일 " + h + "시간 후 초기화" : (h > 0 ? h + "시간 " + m + "분 후 초기화" : m + "분 후 초기화"),
    };
    const L_EN = {
        usage: "Usage",
        gemini: "Gemini Models",
        claude: "Claude and GPT models",
        weekly: "Weekly Limit",
        fiveh: "Five Hour Limit",
        left: "% left",
        loading: "Loading",
        fail: "Could not load usage",
        reset: (d, h, m) => {
            if (d > 0) return "Resets in " + d + "d" + (h > 0 ? " " + h + "h" : "");
            if (h > 0) return "Resets in " + h + "h" + (m > 0 ? " " + m + "m" : "");
            return "Resets in " + m + "m";
        },
    };
    function labels() {
        const el = findSettings();
        const t = el ? settingsLabel(el) : "";
        const lang = (document.documentElement && document.documentElement.lang) || "";
        if (/설정/.test(t) || /^ko/i.test(lang)) return L_KO;
        return L_EN;
    }
    function settingsLabel(el) {
        const aria = (el.getAttribute && el.getAttribute("aria-label")) || "";
        const text = (el.textContent || "").replace(/\s+/g, " ").trim();
        return (aria || text).trim();
    }
    function isSettings(el) {
        if (!el || el.nodeType !== 1) return false;
        if (el.closest && el.closest("[" + ATTR + "]")) return false;
        return SETTINGS_RE.test(settingsLabel(el));
    }
    function findSettings() {
        const doc = document;
        if (!doc) return null;
        const nodes = doc.querySelectorAll("button, a, [role='button'], [aria-label]");
        const hits = [];
        for (const el of nodes) {
            if (isSettings(el)) hits.push(el);
        }
        if (!hits.length) return null;
        let best = hits[0];
        let bestScore = -1;
        for (const el of hits) {
            const r = el.getBoundingClientRect();
            if (r.width < 1 || r.height < 1) continue;
            const score = (r.left < 280 ? 1000 : 0) + r.bottom - r.left * 0.2;
            if (score > bestScore) {
                best = el;
                bestScore = score;
            }
        }
        return best;
    }
    function hostFor(el) {
        let cur = el;
        for (let i = 0; i < 5 && cur.parentElement; i++) {
            const p = cur.parentElement;
            const tag = (p.tagName || "").toLowerCase();
            if (tag === "nav" || tag === "aside") break;
            const cls = (typeof p.className === "string" ? p.className : "");
            if (/sidebar|rail|nav/i.test(cls)) break;
            if (p.getAttribute && /sidebar/i.test(p.getAttribute("data-testid") || "")) break;
            cur = p;
        }
        return cur;
    }
    function ring(frac) {
        const f = Math.max(0, Math.min(1, Number.isFinite(frac) ? frac : 0));
        const r = 5.5, c = 2 * Math.PI * r, dash = (f * c).toFixed(2);
        return `<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r="${r}" fill="none" stroke="currentColor" opacity=".2" stroke-width="2"/><circle cx="7" cy="7" r="${r}" fill="none" stroke="#3d9a5a" stroke-width="2" stroke-linecap="round" transform="rotate(-90 7 7)" stroke-dasharray="${dash} ${c.toFixed(2)}"/></svg>`;
    }
    function fmtReset(iso, L) {
        if (!iso) return "";
        const t = Date.parse(iso);
        if (!Number.isFinite(t)) return "";
        let sec = Math.max(0, Math.floor((t - Date.now()) / 1000));
        const d = Math.floor(sec / 86400);
        sec -= d * 86400;
        const h = Math.floor(sec / 3600);
        sec -= h * 3600;
        const m = Math.floor(sec / 60);
        return L.reset(d, h, m);
    }
    function pickBucket(groups, ids) {
        for (const g of groups || []) {
            for (const b of g.buckets || []) {
                if (ids.includes(b.bucketId) || ids.includes(b.window))
                    return b;
            }
        }
        return null;
    }
    function row(label, bucket, L) {
        const frac = bucket && Number.isFinite(bucket.remainingFraction) ? bucket.remainingFraction : null;
        const pct = frac == null ? "—" : Math.round(frac * 100) + L.left;
        const reset = bucket ? fmtReset(bucket.resetTime, L) : "";
        return `<div class="row"><span class="lab">${label}</span><span class="pct">${pct}</span>${ring(frac == null ? 0 : frac)}</div>${reset ? `<div class="reset">${reset}</div>` : ""}`;
    }
    function render(root, data) {
        const L = labels();
        const groups = data && data.ok ? data.groups : [];
        const gw = pickBucket(groups, ["gemini-weekly"]) || pickBucket(groups.filter(g => /gemini/i.test(g.displayName)), ["weekly"]);
        const g5 = pickBucket(groups, ["gemini-5h"]) || pickBucket(groups.filter(g => /gemini/i.test(g.displayName)), ["5h"]);
        const cw = pickBucket(groups, ["3p-weekly"]) || pickBucket(groups.filter(g => /claude|gpt/i.test(g.displayName)), ["weekly"]);
        const c5 = pickBucket(groups, ["3p-5h"]) || pickBucket(groups.filter(g => /claude|gpt/i.test(g.displayName)), ["5h"]);
        let body;
        if (!data) {
            body = `<div class="reset">${L.loading}</div>`;
        }
        else if (!data.ok) {
            body = `<div class="reset">${L.fail}</div>`;
        }
        else {
            body = `<div class="g"><div class="gt">${L.gemini}</div>${row(L.weekly, gw, L)}${row(L.fiveh, g5, L)}</div><div class="g"><div class="gt">${L.claude}</div>${row(L.weekly, cw, L)}${row(L.fiveh, c5, L)}</div>`;
        }
        root.innerHTML = `<div class="h">${L.usage}</div>${body}`;
    }
    function ensure() {
        const doc = document;
        if (!doc || !doc.body) return null;
        if (!doc.getElementById("agy-usage-hud-style")) {
            const st = doc.createElement("style");
            st.id = "agy-usage-hud-style";
            st.textContent = css;
            doc.documentElement.appendChild(st);
        }
        let root = doc.getElementById("agy-usage-hud");
        const settings = findSettings();
        if (!settings) return root;
        const host = hostFor(settings);
        if (!root) {
            root = doc.createElement("div");
            root.id = "agy-usage-hud";
            root.setAttribute(ATTR, "1");
        }
        if (host && host.parentElement && root.nextElementSibling !== host) {
            try { host.parentElement.insertBefore(root, host); }
            catch { /* ignore */ }
        }
        return root;
    }
    async function refresh() {
        const root = ensure();
        if (!root) return;
        try {
            const data = await ipc.invoke("agy-usage-hud:get-quota");
            last = data;
            render(root, data);
        }
        catch {
            render(root, last || { ok: false });
        }
    }
    function start() {
        ensure();
        const el = ensure() || document.getElementById("agy-usage-hud");
        if (el) render(el, last);
        refresh();
        if (timer) clearInterval(timer);
        timer = setInterval(refresh, 60000);
        const mo = new MutationObserver(() => ensure());
        if (document.documentElement) {
            mo.observe(document.documentElement, { childList: true, subtree: true });
        }
        window.addEventListener("focus", refresh);
    }
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", start, { once: true });
    }
    else {
        start();
    }
}
