/* AGY_USAGE_HUD */
function agyUsageHudIsLoopback(hostname) {
    const n = String(hostname || "").toLowerCase();
    return n === "127.0.0.1" || n === "localhost" || n === "::1" || n === "[::1]";
}
function agyUsageHudPick(obj, keys) {
    if (!obj || typeof obj !== "object") return undefined;
    for (const k of keys) {
        if (obj[k] != null) return obj[k];
    }
    return undefined;
}
function agyUsageHudGroups(parsed) {
    if (!parsed || typeof parsed !== "object") return [];
    const g = agyUsageHudPick(parsed, ["groups", "quotaGroups", "quota_groups"])
        || agyUsageHudPick(parsed.response || {}, ["groups", "quotaGroups", "quota_groups"])
        || parsed.userQuotaSummary?.groups
        || parsed.quotaSummary?.groups;
    return Array.isArray(g) ? g : [];
}
function agyUsageHudFraction(b) {
    const direct = Number(agyUsageHudPick(b, ["remainingFraction", "remaining_fraction"]));
    if (Number.isFinite(direct)) return direct;
    const rem = b?.remaining;
    if (!rem || typeof rem !== "object") return null;
    if (rem.case === "remainingFraction" && Number.isFinite(Number(rem.value)))
        return Number(rem.value);
    const nested = Number(agyUsageHudPick(rem, ["remainingFraction", "remaining_fraction", "value"]));
    return Number.isFinite(nested) ? nested : null;
}
function agyUsageHudReset(b) {
    const rt = agyUsageHudPick(b, ["resetTime", "reset_time"]);
    if (typeof rt === "string" && rt) return rt;
    if (rt && typeof rt === "object") {
        if (typeof rt.seconds === "number")
            return new Date(rt.seconds * 1000).toISOString();
        if (typeof rt.iso === "string") return rt.iso;
        if (typeof rt.value === "string") return rt.value;
    }
    return "";
}
function agyUsageHudSanitize(parsed) {
    const groups = agyUsageHudGroups(parsed);
    return groups.map((g) => ({
        displayName: String(agyUsageHudPick(g, ["displayName", "display_name"]) || ""),
        buckets: Array.isArray(g?.buckets)
            ? g.buckets.map((b) => ({
                bucketId: String(agyUsageHudPick(b, ["bucketId", "bucket_id"]) || ""),
                window: String(agyUsageHudPick(b, ["window"]) || ""),
                remainingFraction: agyUsageHudFraction(b),
                resetTime: agyUsageHudReset(b),
            }))
            : [],
    }));
}
function agyUsageHudFetchQuota() {
    const base = (0, authBootstrap_1.getActiveLsBaseUrl)();
    const csrf = (0, authBootstrap_1.getActiveLsCsrfToken)();
    if (!base || !csrf) {
        return Promise.resolve({ ok: false, error: "offline" });
    }
    let url;
    try {
        url = new URL("/exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary", base);
    }
    catch {
        return Promise.resolve({ ok: false, error: "offline" });
    }
    const isHttps = url.protocol === "https:";
    const isHttp = url.protocol === "http:";
    if ((!isHttps && !isHttp) || !agyUsageHudIsLoopback(url.hostname)) {
        return Promise.resolve({ ok: false, error: "offline" });
    }
    const payloads = [
        "{}",
        '{"metadata":{"ideName":"antigravity","extensionName":"antigravity","locale":"ko"}}',
    ];
    const requestOne = (payload) => new Promise((resolve) => {
        const requestOptions = {
            method: "POST",
            agent: false,
            ...(isHttps ? { rejectUnauthorized: false } : {}),
            headers: {
                "Content-Type": "application/json",
                "Content-Length": Buffer.byteLength(payload),
                "x-codeium-csrf-token": csrf,
                "Connect-Protocol-Version": "1",
            },
        };
        const requestFn = isHttps ? https.request : http.request;
        let req;
        try {
            req = requestFn(url, requestOptions, (res) => {
                let body = "";
                res.setEncoding("utf8");
                res.on("data", (chunk) => {
                    if (body.length < 200000)
                        body += chunk;
                });
                res.on("end", () => {
                    if ((res.statusCode ?? 0) !== 200) {
                        resolve({ ok: false, error: "http", status: res.statusCode ?? 0 });
                        return;
                    }
                    try {
                        const parsed = JSON.parse(body);
                        const groups = agyUsageHudSanitize(parsed);
                        const hasNum = groups.some((g) => (g.buckets || []).some((b) => Number.isFinite(b.remainingFraction)));
                        resolve({ ok: true, groups, hasNum });
                    }
                    catch {
                        resolve({ ok: false, error: "parse" });
                    }
                });
                res.on("error", () => resolve({ ok: false, error: "net" }));
            });
            req.on("error", () => resolve({ ok: false, error: "net" }));
            req.setTimeout(8000, () => {
                req?.destroy();
                resolve({ ok: false, error: "timeout" });
            });
            req.end(payload);
        }
        catch {
            resolve({ ok: false, error: "net" });
        }
    });
    return (async () => {
        let last = { ok: false, error: "offline" };
        for (const payload of payloads) {
            last = await requestOne(payload);
            if (last.ok && last.hasNum) {
                return { ok: true, groups: last.groups };
            }
        }
        if (last.ok) return { ok: true, groups: last.groups };
        return { ok: false, error: last.error || "http" };
    })();
}
