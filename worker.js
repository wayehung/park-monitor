var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/sources.js
var CONFIG = {
  // 監控區域關鍵字（標題或摘要需含其一）
  areaKeywords: ["\u5927\u6B66\u5D19", "\u745E\u82B3", "\u5B89\u6A02\u5340", "\u7522\u696D\u5712\u5340", "\u5DE5\u696D\u5340"],
  // 事故關鍵字（需與區域關鍵字同時出現）
  incidentKeywords: [
    "\u706B\u707D",
    "\u7206\u70B8",
    "\u5316\u5B78",
    "\u6D29\u6F0F",
    "\u6BD2\u6027",
    "\u7A7A\u6C61",
    "\u7A7A\u6C23\u6C61\u67D3",
    "\u7570\u5473",
    "\u5EE2\u6C34",
    "\u6C61\u67D3",
    "\u5DE5\u5B89",
    "\u8077\u696D\u707D\u5BB3",
    "\u8F3B\u5C04"
  ],
  // NCDR 示警類別白名單：縣市 feed 已限定基隆/新北，
  // 這些類別出現就推播（強風、降雨等日常氣象示警不在名單內，不推播）。
  ncdrAlertTypes: [
    "\u5730\u9707",
    "\u6D77\u562F",
    "\u6DF9\u6C34",
    "\u571F\u77F3\u6D41",
    "\u98B1\u98A8",
    "\u706B\u707D",
    "\u7206\u70B8",
    "\u5316\u5B78",
    "\u9053\u8DEF\u5C01\u9589",
    "\u505C\u6C34",
    "\u505C\u96FB"
  ],
  // 只推播這個時間窗內發布的事件，避免舊消息補推
  maxAgeHours: { nfa: 72, ncdr: 12 }
};
var NFA_URL = "https://www.nfa.gov.tw/cht/index.php?code=list&ids=22";
var NCDR_COUNTIES = ["\u57FA\u9686\u5E02", "\u65B0\u5317\u5E02"];
var ncdrUrl = /* @__PURE__ */ __name((county) => `https://alerts.ncdr.nat.gov.tw/RssAtomFeed.ashx?County=${encodeURIComponent(county)}`, "ncdrUrl");
function decodeEntities(s) {
  return s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/&#x200b;/gi, "").replace(/​/g, "");
}
__name(decodeEntities, "decodeEntities");
function stripTags(s) {
  return decodeEntities(s.replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();
}
__name(stripTags, "stripTags");
function parseRocDate(s) {
  const m = s && s.match(/(\d{2,3})-(\d{1,2})-(\d{1,2})/);
  if (!m)
    return null;
  const year = Number(m[1]) + 1911;
  return /* @__PURE__ */ new Date(`${year}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}T00:00:00+08:00`);
}
__name(parseRocDate, "parseRocDate");
function parseCapDate(s) {
  if (!s)
    return null;
  const m = s.match(/(\d{4})\/(\d{1,2})\/(\d{1,2})\s*(上午|下午)?\s*(\d{1,2}):(\d{2}):(\d{2})/);
  if (!m)
    return null;
  let hour = Number(m[5]);
  if (m[4] === "\u4E0B\u5348" && hour < 12)
    hour += 12;
  if (m[4] === "\u4E0A\u5348" && hour === 12)
    hour = 0;
  const iso = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}T${String(hour).padStart(2, "0")}:${m[6]}:${m[7]}+08:00`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}
__name(parseCapDate, "parseCapDate");
function parseNfaList(html) {
  const items = [];
  const rowRe = /<a\s+href="(https:\/\/www\.nfa\.gov\.tw\/[^"]*article_id=(\d+)[^"]*)"[^>]*>(.*?)<\/a>[\s\S]{0,300}?(\d{2,3}-\d{1,2}-\d{1,2})/g;
  let m;
  while ((m = rowRe.exec(html)) !== null) {
    const title = stripTags(m[3]);
    if (!title)
      continue;
    items.push({
      source: "nfa",
      id: `nfa:${m[2]}`,
      title,
      body: title,
      url: decodeEntities(m[1]),
      publishedAt: parseRocDate(m[4])
    });
  }
  return items;
}
__name(parseNfaList, "parseNfaList");
function parseNcdrAtom(xml, county) {
  const items = [];
  const entryRe = /<entry>([\s\S]*?)<\/entry>/g;
  const pick = /* @__PURE__ */ __name((block, tag) => {
    const mm = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
    return mm ? stripTags(mm[1]) : "";
  }, "pick");
  let m;
  while ((m = entryRe.exec(xml)) !== null) {
    const block = m[1];
    const id = pick(block, "id");
    const title = pick(block, "title");
    const summary = pick(block, "summary");
    const linkMatch = block.match(/<link[^>]*rel="alternate"[^>]*href="([^"]+)"/);
    const updated = pick(block, "updated");
    if (!id || !title)
      continue;
    items.push({
      source: "ncdr",
      id: `ncdr:${id}`,
      title: `\u3010${title}\u3011${county}`,
      body: summary || title,
      category: title,
      county,
      url: linkMatch ? decodeEntities(linkMatch[1]) : "https://alerts.ncdr.nat.gov.tw/",
      publishedAt: updated ? new Date(updated) : null,
      expiresAt: parseCapDate(pick(block, "cap:expires")),
      msgType: pick(block, "cap:msgType")
    });
  }
  return items;
}
__name(parseNcdrAtom, "parseNcdrAtom");
var includesAny = /* @__PURE__ */ __name((text, words) => words.some((w) => text.includes(w)), "includesAny");
function matchesFilter(item, config = CONFIG, area = null) {
  const text = `${item.title} ${item.body || ""}`;
  const areaKeywords = area && area.keywords && area.keywords.length ? area.keywords : config.areaKeywords;
  const counties = area && area.counties && area.counties.length ? area.counties : NCDR_COUNTIES;
  if (item.source === "ncdr") {
    if (item.msgType === "Cancel")
      return false;
    if (includesAny(text, areaKeywords) && includesAny(text, config.incidentKeywords)) {
      return true;
    }
    return (!item.county || counties.includes(item.county)) && config.ncdrAlertTypes.some((t) => (item.category || "").includes(t));
  }
  return includesAny(text, areaKeywords) && includesAny(text, config.incidentKeywords);
}
__name(matchesFilter, "matchesFilter");
function isRecent(item, now = /* @__PURE__ */ new Date(), config = CONFIG) {
  if (!item.publishedAt || Number.isNaN(item.publishedAt.getTime()))
    return false;
  const maxMs = (config.maxAgeHours[item.source] ?? 24) * 3600 * 1e3;
  if (now.getTime() - item.publishedAt.getTime() > maxMs)
    return false;
  if (item.expiresAt && item.expiresAt.getTime() < now.getTime())
    return false;
  return true;
}
__name(isRecent, "isRecent");
async function fetchAllIncidents(fetchFn = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), counties = NCDR_COUNTIES) {
  const headers = { "user-agent": "park-monitor-push/1.0 (+https://wayehung.github.io/park-monitor/)" };
  const results = [];
  const errors = [];
  try {
    const res = await fetchFn(NFA_URL, { headers });
    if (!res.ok)
      throw new Error(`HTTP ${res.status}`);
    results.push(...parseNfaList(await res.text()));
  } catch (e) {
    errors.push({ source: "nfa", error: String(e && e.message || e) });
  }
  for (const county of counties) {
    await sleep(3100);
    try {
      const res = await fetchFn(ncdrUrl(county), { headers });
      if (!res.ok)
        throw new Error(`HTTP ${res.status}`);
      results.push(...parseNcdrAtom(await res.text(), county));
    } catch (e) {
      errors.push({ source: `ncdr:${county}`, error: String(e && e.message || e) });
    }
  }
  const byId = new Map(results.map((i) => [i.id, i]));
  return { incidents: [...byId.values()], errors };
}
__name(fetchAllIncidents, "fetchAllIncidents");

// src/water.js
var WATER_URLS = [
  "http://60.248.166.117.nip.io/php/Real.php",
  "http://60-248-166-117.sslip.io/php/Real.php",
  "http://60.248.166.117/php/Real.php"
];
var WATER_THRESHOLDS = { phLow: 6.3, phHigh: 7.3, ssHigh: 14, codHigh: 100 };
async function fetchWater(fetchImpl = fetch) {
  let lastError;
  for (const url of WATER_URLS) {
    try {
      const res = await fetchImpl(url, { headers: { "user-agent": "park-monitor-push/1.1" } });
      if (!res.ok)
        throw new Error("water source HTTP " + res.status);
      return parseWater(await res.text());
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError || new Error("water source unavailable");
}
__name(fetchWater, "fetchWater");
function parseWater(raw) {
  const text = raw.replace(/^﻿/, "");
  const data = JSON.parse(text);
  const d = data.D01 || {};
  return {
    ph: parseFloat(d.pH),
    cod: parseFloat(d.COD),
    ss: parseFloat(d.SS),
    temp: parseFloat(d.Temp),
    ec: parseFloat(d.EC),
    flowHour: parseFloat(d.Flow_hour),
    at: (/* @__PURE__ */ new Date()).toISOString()
  };
}
__name(parseWater, "parseWater");
function validateThresholds(t) {
  if (!t || typeof t !== "object")
    return null;
  const phLow = Number(t.phLow), phHigh = Number(t.phHigh);
  const ssHigh = Number(t.ssHigh), codHigh = Number(t.codHigh);
  if (![phLow, phHigh, ssHigh, codHigh].every(Number.isFinite))
    return null;
  if (phLow < 0 || phHigh > 14 || phLow >= phHigh)
    return null;
  if (ssHigh <= 0 || ssHigh > 1e4 || codHigh <= 0 || codHigh > 1e4)
    return null;
  return { phLow, phHigh, ssHigh, codHigh };
}
__name(validateThresholds, "validateThresholds");
function waterAlerts(w, thresholds = WATER_THRESHOLDS) {
  const t = { ...WATER_THRESHOLDS, ...thresholds };
  const alerts = [];
  if (Number.isFinite(w.ph) && w.ph < t.phLow)
    alerts.push({ key: "ph-low", title: `\u26A0\uFE0F \u5927\u6B66\u5D19\u653E\u6D41 pH \u904E\u4F4E\uFF1A${w.ph}\uFF08\u6A19\u6E96 \u2265 ${t.phLow}\uFF09` });
  if (Number.isFinite(w.ph) && w.ph > t.phHigh)
    alerts.push({ key: "ph-high", title: `\u26A0\uFE0F \u5927\u6B66\u5D19\u653E\u6D41 pH \u904E\u9AD8\uFF1A${w.ph}\uFF08\u6A19\u6E96 \u2264 ${t.phHigh}\uFF09` });
  if (Number.isFinite(w.ss) && w.ss > t.ssHigh)
    alerts.push({ key: "ss-high", title: `\u26A0\uFE0F \u5927\u6B66\u5D19\u653E\u6D41 SS \u904E\u9AD8\uFF1A${w.ss} mg/L\uFF08\u6A19\u6E96 \u2264 ${t.ssHigh}\uFF09` });
  if (Number.isFinite(w.cod) && w.cod > t.codHigh)
    alerts.push({ key: "cod-high", title: `\u26A0\uFE0F \u5927\u6B66\u5D19\u653E\u6D41 COD \u904E\u9AD8\uFF1A${w.cod} mg/L\uFF08\u6A19\u6E96 \u2264 ${t.codHigh}\uFF09` });
  return alerts;
}
__name(waterAlerts, "waterAlerts");

// src/duty-log.js
var DUTY_LOG_KEY = "meta:duty-log-days";
var DUTY_LOG_KEEP_DAYS = 90;
function taipeiDateKey(value) {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime()))
    return null;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(d);
}
__name(taipeiDateKey, "taipeiDateKey");
async function loadJson(kv, key, fallback) {
  try {
    const v = JSON.parse(await kv.get(key) || "null");
    return v == null ? fallback : v;
  } catch (e) {
    return fallback;
  }
}
__name(loadJson, "loadJson");
async function loadDutyLogDays(kv) {
  const days = await loadJson(kv, DUTY_LOG_KEY, {});
  return days && typeof days === "object" && !Array.isArray(days) ? days : {};
}
__name(loadDutyLogDays, "loadDutyLogDays");
async function archiveDutyLogDay(kv, { date, daily, water, thresholds, now = /* @__PURE__ */ new Date() }) {
  if (!date)
    return null;
  const days = await loadDutyLogDays(kv);
  const prev = days[date];
  const eventsJson = JSON.stringify(Array.isArray(daily && daily.events) ? daily.events : []);
  const thresholdsJson = JSON.stringify(validateThresholds(thresholds) || WATER_THRESHOLDS);
  const heartbeat = !prev || !prev.updatedAt || now.getTime() - Date.parse(prev.updatedAt) > 30 * 60 * 1e3;
  if (prev && !heartbeat && JSON.stringify(prev.waterEvents || []) === eventsJson && JSON.stringify(prev.thresholds || {}) === thresholdsJson) {
    return prev;
  }
  days[date] = {
    date,
    waterEvents: Array.isArray(daily && daily.events) ? daily.events : [],
    lastWater: water || null,
    thresholds: validateThresholds(thresholds) || WATER_THRESHOLDS,
    updatedAt: now.toISOString()
  };
  const keep = Object.keys(days).sort().slice(-DUTY_LOG_KEEP_DAYS);
  const pruned = {};
  for (const key of keep)
    pruned[key] = days[key];
  try {
    await kv.put(DUTY_LOG_KEY, JSON.stringify(pruned));
  } catch (e) {
  }
  return pruned[date];
}
__name(archiveDutyLogDay, "archiveDutyLogDay");
function dosingEventsForDate(events, openEvent, date) {
  const rows = (Array.isArray(events) ? events : []).filter((e) => {
    if (!e || !e.startAt)
      return false;
    return taipeiDateKey(e.startAt) === date || e.stopAt && taipeiDateKey(e.stopAt) === date;
  }).map((e) => ({ ...e, source: e.source || "auto", open: false }));
  if (openEvent && openEvent.startAt && taipeiDateKey(openEvent.startAt) <= date) {
    rows.push({ ...openEvent, stopAt: null, source: openEvent.source || "auto", open: true });
  }
  return rows.sort((a, b) => a.startAt - b.startAt);
}
__name(dosingEventsForDate, "dosingEventsForDate");
async function buildDutyLog(kv, date, now = /* @__PURE__ */ new Date()) {
  const today = taipeiDateKey(now);
  const days = await loadDutyLogDays(kv);
  const archived = days[date] || null;
  const dosingEvents = await loadJson(kv, "meta:dosing-events", []);
  const dosingState = await loadJson(kv, "meta:dosing-state", {});
  const openEvent = dosingState && dosingState.openEvent ? dosingState.openEvent : null;
  let waterEvents = archived && Array.isArray(archived.waterEvents) ? archived.waterEvents : [];
  let lastWater = archived ? archived.lastWater || null : null;
  let thresholds = validateThresholds(archived && archived.thresholds) || null;
  let waterUpdatedAt = archived ? archived.updatedAt || null : null;
  if (date === today) {
    const daily = await loadJson(kv, "meta:water-daily", null);
    if (daily && daily.date === today && Array.isArray(daily.events)) {
      waterEvents = daily.events;
    } else if (daily && Array.isArray(daily.events)) {
      const carried = daily.events.filter((e) => e && !e.recoveredAt);
      if (carried.length)
        waterEvents = carried;
    }
    const currentWater = await loadJson(kv, "meta:last-water", null);
    if (currentWater && (!lastWater || Date.parse(currentWater.at || 0) >= Date.parse(lastWater.at || 0))) {
      lastWater = currentWater;
      waterUpdatedAt = currentWater.at || waterUpdatedAt;
    }
    thresholds = validateThresholds(await loadJson(kv, "meta:water-thresholds", null)) || thresholds;
  }
  const available = new Set(Object.keys(days));
  available.add(today);
  for (const e of Array.isArray(dosingEvents) ? dosingEvents : []) {
    if (e && e.startAt)
      available.add(taipeiDateKey(e.startAt));
    if (e && e.stopAt)
      available.add(taipeiDateKey(e.stopAt));
  }
  if (openEvent && openEvent.startAt)
    available.add(taipeiDateKey(openEvent.startAt));
  return {
    ok: true,
    date,
    today,
    availableDates: [...available].filter(Boolean).sort().reverse().slice(0, DUTY_LOG_KEEP_DAYS),
    dosing: {
      reliable: date === today ? dosingState.reliable ?? null : null,
      activePump: date === today ? dosingState.activePump || null : null,
      lastSeenAt: date === today ? dosingState.lastSeenAt || null : null,
      events: dosingEventsForDate(dosingEvents, date <= today ? openEvent : null, date)
    },
    water: {
      events: waterEvents,
      lastWater,
      thresholds: thresholds || WATER_THRESHOLDS,
      updatedAt: waterUpdatedAt,
      archived: !!archived
    },
    generatedAt: now.toISOString()
  };
}
__name(buildDutyLog, "buildDutyLog");

// src/poll.js
var WATER_FAIL_LIMIT = 3;
function taipeiDate(now) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(now);
}
__name(taipeiDate, "taipeiDate");
async function loadDaily(kv, now) {
  const today = taipeiDate(now);
  try {
    const d = JSON.parse(await kv.get("meta:water-daily") || "null");
    if (d && d.date === today)
      return d;
    if (d && Array.isArray(d.events)) {
      const carried = d.events.filter((e) => e && !e.recoveredAt);
      if (carried.length) {
        const daily = { date: today, events: carried };
        await kv.put("meta:water-daily", JSON.stringify(daily));
        return daily;
      }
    }
  } catch (e) {
  }
  return { date: today, events: [] };
}
__name(loadDaily, "loadDaily");
async function runWaterCheck({ kv, subscriptions = [], sendTo, fetchFn = fetch, now = /* @__PURE__ */ new Date(), log = console }) {
  const targets = subscriptions.filter((s) => {
    const parks = s.subscription.parks;
    return !parks || (parks.keywords || []).some((k) => k.includes("\u5927\u6B66\u5D19"));
  });
  const pushToTargets = /* @__PURE__ */ __name(async (item) => {
    let sent = 0;
    try {
      const prev = JSON.parse(await kv.get("meta:last-incidents") || "[]");
      prev.unshift({ id: item.id, title: item.title, body: item.body, url: item.url, source: "water", at: now.toISOString() });
      await kv.put("meta:last-incidents", JSON.stringify(prev.slice(0, 20)));
    } catch (e) {
    }
    if (sendTo)
      for (const t of targets)
        sent += (await sendTo(item, t)).sent;
    return sent;
  }, "pushToTargets");
  let water;
  try {
    water = await fetchWater(fetchFn);
    if (!Number.isFinite(water.ph) || !Number.isFinite(water.ss))
      throw new Error("water values missing");
  } catch (e) {
    log.warn(`[water] \u6293\u53D6\u5931\u6557: ${e && e.message || e}`);
    let fail = {};
    try {
      fail = JSON.parse(await kv.get("meta:water-fail-state") || "{}");
    } catch (err) {
    }
    fail.count = (fail.count || 0) + 1;
    let pushed2 = 0;
    if (fail.count >= WATER_FAIL_LIMIT && !fail.notifiedAt) {
      fail.notifiedAt = now.toISOString();
      pushed2 = await pushToTargets({
        id: `water:source-down:${now.toISOString()}`,
        title: "\u26A0\uFE0F \u5927\u6B66\u5D19\u653E\u6D41\u6C34\u8CEA\u76E3\u63A7\u4E2D\u65B7",
        body: `\u5DF2\u9023\u7E8C ${fail.count} \u6B21\u6293\u4E0D\u5230\u653E\u6D41(D01)\u5373\u6642\u8CC7\u6599\uFF0CpH\uFF0FSS \u8D85\u6A19\u63A8\u64AD\u66AB\u6642\u7121\u6CD5\u5224\u65B7\uFF0C\u8ACB\u7559\u610F\u6C34\u8CEA\u9801\u9762`,
        url: "https://wayehung.github.io/park-monitor/",
        source: "water"
      });
      log.warn(`[water] \u4F86\u6E90\u4E2D\u65B7\u63A8\u64AD pushed=${pushed2}`);
    }
    try {
      await kv.put("meta:water-fail-state", JSON.stringify(fail));
    } catch (e2) {
    }
    return { ok: false, pushed: pushed2, failCount: fail.count };
  }
  let recoveredPushed = 0;
  try {
    const fail = JSON.parse(await kv.get("meta:water-fail-state") || "{}");
    if (fail.notifiedAt) {
      recoveredPushed = await pushToTargets({
        id: `water:source-recovered:${now.toISOString()}`,
        title: "\u2705 \u5927\u6B66\u5D19\u653E\u6D41\u6C34\u8CEA\u76E3\u63A7\u5DF2\u6062\u5FA9",
        body: `\u653E\u6D41(D01) pH ${water.ph}\uFF5CCOD ${water.cod} mg/L\uFF5CSS ${water.ss} mg/L\uFF0C\u8D85\u6A19\u63A8\u64AD\u6062\u5FA9\u5224\u65B7`,
        url: "https://wayehung.github.io/park-monitor/",
        source: "water"
      });
    }
    if (fail.count)
      await kv.put("meta:water-fail-state", "{}");
  } catch (e) {
  }
  try {
    const prevWater = JSON.parse(await kv.get("meta:last-water") || "null");
    const staleWater = !prevWater || !prevWater.at || now.getTime() - Date.parse(prevWater.at) > 15 * 60 * 1e3;
    if (!prevWater || prevWater.ph !== water.ph || prevWater.cod !== water.cod || prevWater.ss !== water.ss || staleWater) {
      await kv.put("meta:last-water", JSON.stringify(water));
    }
  } catch (e) {
  }
  try {
    await loadDaily(kv, now);
  } catch (e) {
  }
  let thresholds = WATER_THRESHOLDS;
  try {
    thresholds = validateThresholds(JSON.parse(await kv.get("meta:water-thresholds") || "null")) || WATER_THRESHOLDS;
  } catch (e) {
  }
  const alerts = waterAlerts(water, thresholds);
  let state = {};
  try {
    state = JSON.parse(await kv.get("meta:water-alert-state") || "{}");
  } catch (e) {
  }
  let pushed = recoveredPushed;
  const nextState = {};
  for (const a of alerts) {
    nextState[a.key] = state[a.key] || now.toISOString();
    if (state[a.key])
      continue;
    const item = {
      id: `water:${a.key}:${now.toISOString()}`,
      title: a.title,
      body: `\u653E\u6D41(D01) pH ${water.ph}\uFF5CCOD ${water.cod} mg/L\uFF5CSS ${water.ss} mg/L`,
      url: "https://wayehung.github.io/park-monitor/",
      source: "water"
    };
    try {
      const daily = await loadDaily(kv, now);
      daily.events.push({
        key: a.key,
        label: a.title.replace(/^⚠️\s*/, ""),
        ph: water.ph,
        cod: water.cod,
        ss: water.ss,
        at: now.toISOString(),
        recoveredAt: null
      });
      await kv.put("meta:water-daily", JSON.stringify(daily));
    } catch (e) {
    }
    pushed += await pushToTargets(item);
    log.info(`[water] \u7570\u5E38\u63A8\u64AD ${a.key} pushed=${pushed}`);
  }
  const LABELS = { "ph-low": "pH \u904E\u4F4E", "ph-high": "pH \u904E\u9AD8", "ss-high": "SS \u904E\u9AD8", "cod-high": "COD \u904E\u9AD8" };
  for (const key of Object.keys(state)) {
    if (nextState[key])
      continue;
    const item = {
      id: `water:${key}-recovered:${now.toISOString()}`,
      title: `\u2705 \u5927\u6B66\u5D19\u653E\u6D41${LABELS[key] || ""}\u5DF2\u6062\u5FA9\u6B63\u5E38`,
      body: `\u653E\u6D41(D01) pH ${water.ph}\uFF5CCOD ${water.cod} mg/L\uFF5CSS ${water.ss} mg/L\uFF08\u7570\u5E38\u767C\u751F\u65BC ${state[key]}\uFF09`,
      url: "https://wayehung.github.io/park-monitor/",
      source: "water"
    };
    try {
      const prev = JSON.parse(await kv.get("meta:last-incidents") || "[]");
      prev.unshift({ id: item.id, title: item.title, body: item.body, url: item.url, source: "water", at: now.toISOString() });
      await kv.put("meta:last-incidents", JSON.stringify(prev.slice(0, 20)));
    } catch (e) {
    }
    try {
      const daily = await loadDaily(kv, now);
      for (let i = daily.events.length - 1; i >= 0; i--) {
        if (daily.events[i].key === key && !daily.events[i].recoveredAt) {
          daily.events[i].recoveredAt = now.toISOString();
          break;
        }
      }
      await kv.put("meta:water-daily", JSON.stringify(daily));
    } catch (e) {
    }
    log.info(`[water] ${key} \u5DF2\u6062\u5FA9\u6B63\u5E38\uFF0C\u8A18\u9304\u6062\u5FA9\u6642\u9593`);
  }
  if (JSON.stringify(state) !== JSON.stringify(nextState)) {
    try {
      await kv.put("meta:water-alert-state", JSON.stringify(nextState));
    } catch (e) {
    }
  }
  try {
    const daily = await loadDaily(kv, now);
    await archiveDutyLogDay(kv, { date: daily.date, daily, water, thresholds, now });
  } catch (e) {
  }
  return { ok: true, water, alerts: alerts.map((a) => a.key), pushed };
}
__name(runWaterCheck, "runWaterCheck");
var SEEN_TTL_SEC = 7 * 24 * 3600;
var INIT_KEY = "meta:initialized";
async function runPoll({ kv, sendToAll, sendTo, subscriptions = [], fetchFn = fetch, sleep, now = /* @__PURE__ */ new Date(), config = CONFIG, log = console }) {
  const counties = [...new Set(subscriptions.flatMap((s) => s.subscription.parks && s.subscription.parks.counties || ["\u57FA\u9686\u5E02", "\u65B0\u5317\u5E02"]))];
  const { incidents, errors } = await fetchAllIncidents(fetchFn, sleep, counties.length ? counties : void 0);
  for (const e of errors)
    log.warn(`[poll] \u4F86\u6E90\u5931\u6557 ${e.source}: ${e.error}`);
  const SOURCE_FAIL_LIMIT = 3;
  const SOURCE_NOTIFY_COOLDOWN_MS = 6 * 3600 * 1e3;
  const SOURCE_LABELS = { nfa: "\u6D88\u9632\u7F72\u707D\u60C5\u8A0A\u606F" };
  const sourceLabel = /* @__PURE__ */ __name((s) => SOURCE_LABELS[s] || `NCDR \u6C11\u751F\u793A\u8B66\uFF08${s.replace(/^ncdr:/, "")}\uFF09`, "sourceLabel");
  const expectedSources = ["nfa", ...(counties.length ? counties : ["\u57FA\u9686\u5E02", "\u65B0\u5317\u5E02"]).map((c) => `ncdr:${c}`)];
  const failedSources = new Set(errors.map((e) => e.source));
  let sourcePushed = 0;
  const pushSystem = /* @__PURE__ */ __name(async (item) => {
    try {
      const prev = JSON.parse(await kv.get("meta:last-incidents") || "[]");
      prev.unshift({ id: item.id, title: item.title, body: item.body, url: item.url, source: "system", at: now.toISOString() });
      await kv.put("meta:last-incidents", JSON.stringify(prev.slice(0, 20)));
    } catch (e) {
    }
    if (subscriptions.length && sendTo) {
      let sent = 0;
      for (const s of subscriptions)
        sent += (await sendTo(item, s)).sent;
      return sent;
    }
    return sendToAll ? (await sendToAll(item)).sent : 0;
  }, "pushSystem");
  try {
    let state = {};
    try {
      state = JSON.parse(await kv.get("meta:source-fail-state") || "{}");
    } catch (e) {
    }
    for (const src of expectedSources) {
      if (failedSources.has(src)) {
        const st = state[src] || {};
        st.count = (st.count || 0) + 1;
        if (st.count >= SOURCE_FAIL_LIMIT && !st.notifiedAt) {
          st.notifiedAt = now.toISOString();
          const last = st.lastNotifiedAt ? Date.parse(st.lastNotifiedAt) : NaN;
          if (Number.isFinite(last) && now.getTime() - last < SOURCE_NOTIFY_COOLDOWN_MS) {
            st.pushed = false;
            log.warn(`[poll] ${src} \u4F86\u6E90\u518D\u6B21\u4E2D\u65B7\uFF0C\u51B7\u537B\u671F\u5167\u4E0D\u91CD\u8907\u63A8\u64AD`);
          } else {
            st.pushed = true;
            st.lastNotifiedAt = now.toISOString();
            sourcePushed += await pushSystem({
              id: `system:source-down:${src}:${now.toISOString()}`,
              title: `\u26A0\uFE0F ${sourceLabel(src)}\u76E3\u63A7\u4E2D\u65B7`,
              body: `\u5DF2\u9023\u7E8C ${st.count} \u6B21\u6293\u4E0D\u5230${sourceLabel(src)}\uFF0C\u4E8B\u6545\u63A8\u64AD\u66AB\u6642\u7121\u6CD5\u5224\u65B7\uFF0C\u8ACB\u7559\u610F\u5B98\u65B9\u8CC7\u8A0A`,
              url: "https://wayehung.github.io/park-monitor/",
              source: "system"
            });
            log.warn(`[poll] ${src} \u4F86\u6E90\u4E2D\u65B7\u63A8\u64AD pushed=${sourcePushed}`);
          }
        }
        state[src] = st;
      } else if (state[src]) {
        const prev = state[src];
        if (prev.notifiedAt && prev.pushed !== false) {
          sourcePushed += await pushSystem({
            id: `system:source-recovered:${src}:${now.toISOString()}`,
            title: `\u2705 ${sourceLabel(src)}\u76E3\u63A7\u5DF2\u6062\u5FA9`,
            body: `${sourceLabel(src)}\u5DF2\u6062\u5FA9\u6293\u53D6\uFF0C\u4E8B\u6545\u63A8\u64AD\u6062\u5FA9\u5224\u65B7`,
            url: "https://wayehung.github.io/park-monitor/",
            source: "system"
          });
        }
        if (prev.lastNotifiedAt)
          state[src] = { count: 0, lastNotifiedAt: prev.lastNotifiedAt };
        else
          delete state[src];
      }
    }
    await kv.put("meta:source-fail-state", JSON.stringify(state));
  } catch (e) {
    log.warn(`[poll] \u4F86\u6E90\u4E2D\u65B7\u72C0\u614B\u8655\u7406\u5931\u6557: ${e && e.message || e}`);
  }
  const initialized = await kv.get(INIT_KEY);
  const matched = incidents.filter((i) => subscriptions.length ? subscriptions.some((s) => matchesFilter(i, config, s.subscription.parks)) : matchesFilter(i, config));
  let pushed = 0;
  let seeded = 0;
  for (const item of incidents) {
    const seenKey = `seen:${item.id}`;
    if (await kv.get(seenKey))
      continue;
    await kv.put(seenKey, now.toISOString(), { expirationTtl: SEEN_TTL_SEC });
    if (!initialized) {
      seeded++;
      continue;
    }
    if (!matched.includes(item))
      continue;
    if (!isRecent(item, now, config))
      continue;
    try {
      const prev = JSON.parse(await kv.get("meta:last-incidents") || "[]");
      prev.unshift({
        id: item.id,
        title: item.title,
        body: (item.body || "").slice(0, 200),
        url: item.url || "",
        source: item.source,
        at: now.toISOString()
      });
      await kv.put("meta:last-incidents", JSON.stringify(prev.slice(0, 20)));
    } catch (e) {
    }
    if (subscriptions.length && sendTo) {
      for (const s of subscriptions) {
        if (!matchesFilter(item, config, s.subscription.parks))
          continue;
        const result = await sendTo(item, s);
        pushed += result.sent;
      }
    } else {
      const result = await sendToAll(item);
      pushed += result.sent;
    }
    log.info(`[poll] \u5DF2\u63A8\u64AD ${item.id}\u300C${item.title}\u300D`);
  }
  if (!initialized)
    await kv.put(INIT_KEY, now.toISOString());
  return { fetched: incidents.length, matched: matched.length, pushed: pushed + sourcePushed, seeded: initialized ? 0 : seeded, errors };
}
__name(runPoll, "runPoll");
async function listSubscriptions(kv) {
  const subs = [];
  let cursor;
  do {
    const page = await kv.list({ prefix: "sub:", cursor });
    for (const key of page.keys) {
      const raw = await kv.get(key.name);
      if (!raw)
        continue;
      try {
        subs.push({ kvKey: key.name, subscription: JSON.parse(raw) });
      } catch {
      }
    }
    cursor = page.list_complete ? void 0 : page.cursor;
  } while (cursor);
  return subs;
}
__name(listSubscriptions, "listSubscriptions");

// src/dosing.js
var DOSING_URLS = [
  "http://60.248.166.117.nip.io/api/status",
  "http://60-248-166-117.sslip.io/api/status",
  "http://60.248.166.117/api/status"
];
var SITE_URL = "https://wayehung.github.io/park-monitor/";
var DOSING_STALE_MS = 10 * 60 * 1e3;
async function fetchDosing(fetchImpl = fetch, now = /* @__PURE__ */ new Date()) {
  let lastError;
  for (const url of DOSING_URLS) {
    try {
      const res = await fetchImpl(url, { headers: { "user-agent": "park-monitor-push/1.1" } });
      if (!res.ok)
        throw new Error("dosing source HTTP " + res.status);
      return parseDosing(await res.text(), now);
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError || new Error("dosing source unavailable");
}
__name(fetchDosing, "fetchDosing");
function boolOrNull(v) {
  if (v === "1" || v === 1 || v === true)
    return true;
  if (v === "0" || v === 0 || v === false)
    return false;
  return null;
}
__name(boolOrNull, "boolOrNull");
function numOrNull(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
__name(numOrNull, "numOrNull");
function parseDosing(raw, now = /* @__PURE__ */ new Date()) {
  const data = JSON.parse(String(raw).replace(/^﻿/, ""));
  const rows = Array.isArray(data.rows) ? data.rows : [];
  const byName = {};
  for (const r of rows)
    if (r && r.name)
      byName[r.name] = r;
  const val = /* @__PURE__ */ __name((name) => byName[name] ? byName[name].value : void 0, "val");
  const updatedAt = /* @__PURE__ */ __name((name) => byName[name] && byName[name].updated_at ? byName[name].updated_at : null, "updatedAt");
  const activeRaw = String(val("Active_pump") || "UNKNOWN").trim().toUpperCase();
  return {
    activePump: ["A", "B", "STOP"].includes(activeRaw) ? activeRaw : "UNKNOWN",
    runTimeSec: numOrNull(val("Run_time")),
    lastRun: ["A", "B"].includes(String(val("Last_run") || "").trim().toUpperCase()) ? String(val("Last_run")).trim().toUpperCase() : null,
    lastRunAt: updatedAt("Last_run"),
    power: boolOrNull(val("Power")),
    overloadA: boolOrNull(val("Dosing_A_Overload")),
    overloadB: boolOrNull(val("Dosing_B_Overload")),
    diConnected: boolOrNull(val("DI_connected")),
    controllerOnline: boolOrNull(val("Controller_online")),
    apiConnected: boolOrNull(val("API_connected")),
    overTimeMin: numOrNull(val("Over_time")),
    auto: boolOrNull(val("Auto")),
    sourceUpdatedAt: updatedAt("Active_pump"),
    fetchedAt: now.toISOString()
  };
}
__name(parseDosing, "parseDosing");
function dosingReliable(d, now = /* @__PURE__ */ new Date()) {
  if (!d || !["A", "B", "STOP"].includes(d.activePump))
    return false;
  if (d.diConnected === false || d.controllerOnline === false)
    return false;
  const src = d.sourceUpdatedAt ? Date.parse(d.sourceUpdatedAt) : NaN;
  if (!Number.isFinite(src))
    return false;
  if (now.getTime() - src > DOSING_STALE_MS)
    return false;
  return true;
}
__name(dosingReliable, "dosingReliable");
function inferStartAt(d, now = /* @__PURE__ */ new Date()) {
  const byRunTime = Number.isFinite(d.runTimeSec) && d.runTimeSec > 0 ? now.getTime() - d.runTimeSec * 1e3 : null;
  const byLastRun = d.lastRun === d.activePump && d.lastRunAt ? Date.parse(d.lastRunAt) : null;
  if (byLastRun && byRunTime && Math.abs(byLastRun - byRunTime) <= 180 * 1e3)
    return byLastRun;
  if (byRunTime)
    return byRunTime;
  if (byLastRun)
    return byLastRun;
  return now.getTime();
}
__name(inferStartAt, "inferStartAt");
function fmtDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0)
    ms = 0;
  const totalMin = Math.floor(ms / 6e4);
  const h = Math.floor(totalMin / 60), m = totalMin % 60;
  return h > 0 ? `${h} \u5C0F\u6642 ${m} \u5206` : `${m} \u5206`;
}
__name(fmtDuration, "fmtDuration");
function taipeiTime(ts) {
  return new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(new Date(ts));
}
__name(taipeiTime, "taipeiTime");
async function safePut(kv, key, value, log) {
  try {
    await kv.put(key, value);
    return true;
  } catch (e) {
    log.warn(`[dosing] KV \u5BEB\u5165\u5931\u6557 ${key}: ${e && e.message || e}`);
    return false;
  }
}
__name(safePut, "safePut");
function stateSignature(state) {
  const open = state && state.openEvent;
  return [
    state && state.activePump,
    state && state.reliable,
    open ? open.machine + ":" + open.startAt : ""
  ].join("|");
}
__name(stateSignature, "stateSignature");
async function loadJson2(kv, key, fallback) {
  try {
    const v = JSON.parse(await kv.get(key) || "null");
    return v == null ? fallback : v;
  } catch (e) {
    return fallback;
  }
}
__name(loadJson2, "loadJson");
async function runDosingCheck({ kv, subscriptions = [], sendTo, fetchFn = fetch, now = /* @__PURE__ */ new Date(), log = console }) {
  const targets = subscriptions.filter((s) => {
    const parks = s.subscription.parks;
    return !parks || (parks.keywords || []).some((k) => k.includes("\u5927\u6B66\u5D19"));
  });
  const state = await loadJson2(kv, "meta:dosing-state", {});
  const events = await loadJson2(kv, "meta:dosing-events", []);
  let dosing;
  try {
    dosing = await fetchDosing(fetchFn, now);
  } catch (e) {
    log.warn(`[dosing] \u6293\u53D6\u5931\u6557: ${e && e.message || e}`);
    return { ok: false, reliable: false, error: "dosing source unavailable", dosing: null, state, events, pushed: 0, transitions: [] };
  }
  if (!dosingReliable(dosing, now)) {
    const nextState2 = { ...state, reliable: false, lastSeenAt: now.toISOString(), lastDosing: dosing };
    const stale2 = !state.lastSeenAt || now.getTime() - Date.parse(state.lastSeenAt) > 15 * 60 * 1e3;
    if (stateSignature(state) !== stateSignature(nextState2) || stale2) {
      await safePut(kv, "meta:dosing-state", JSON.stringify(nextState2), log);
    }
    log.warn(`[dosing] \u72C0\u614B\u4E0D\u660E active=${dosing.activePump} di=${dosing.diConnected} controller=${dosing.controllerOnline} src=${dosing.sourceUpdatedAt}`);
    return { ok: true, reliable: false, dosing, state: nextState2, events, pushed: 0, transitions: [] };
  }
  const prev = ["A", "B", "STOP"].includes(state.activePump) ? state.activePump : null;
  const cur = dosing.activePump;
  let open = state.openEvent && ["A", "B"].includes(state.openEvent.machine) ? state.openEvent : null;
  const transitions = [];
  const pushes = [];
  const startEvent = /* @__PURE__ */ __name((machine, seeded) => {
    const startAt = inferStartAt({ ...dosing, activePump: machine }, now);
    open = { id: `dosing:${machine}:${startAt}`, machine, startAt, stopAt: null, source: "auto" };
    transitions.push({ type: "start", machine, at: startAt, seeded: !!seeded });
    if (!seeded) {
      pushes.push({
        id: `dosing:start:${machine}:${startAt}`,
        title: `\u{1F9EA} \u52A0\u85E5\u6A5F ${machine} \u5DF2\u555F\u52D5`,
        body: `\u555F\u52D5\u6642\u9593\u7D04 ${taipeiTime(startAt)}\uFF08\u547D\u4EE4\u72C0\u614B\uFF0C\u81EA\u52D5\u8A18\u9304\uFF09`,
        url: SITE_URL,
        source: "dosing"
      });
    }
  }, "startEvent");
  const stopEvent = /* @__PURE__ */ __name((machine) => {
    const stopAt = now.getTime();
    let ev = open && open.machine === machine ? open : null;
    if (!ev) {
      const startAt = dosing.lastRun === machine && dosing.lastRunAt ? Date.parse(dosing.lastRunAt) : null;
      ev = { id: `dosing:${machine}:${startAt || stopAt}`, machine, startAt, stopAt: null, source: "auto" };
    }
    ev = { ...ev, stopAt, durationSec: ev.startAt ? Math.round((stopAt - ev.startAt) / 1e3) : null, stopPrecision: "cron\xB15m" };
    events.push(ev);
    if (open && open.machine === machine)
      open = null;
    transitions.push({ type: "stop", machine, at: stopAt, durationSec: ev.durationSec });
    pushes.push({
      id: `dosing:stop:${machine}:${ev.startAt || stopAt}`,
      title: `\u{1F9EA} \u52A0\u85E5\u6A5F ${machine} \u5DF2\u505C\u6B62\uFF08\u904B\u8F49 ${ev.startAt ? fmtDuration(stopAt - ev.startAt) : "\u6642\u9593\u4E0D\u660E"}\uFF09`,
      body: `\u555F\u52D5 ${ev.startAt ? taipeiTime(ev.startAt) : "\u4E0D\u660E"} \u2192 \u505C\u6B62\u7D04 ${taipeiTime(stopAt)}\uFF08\u81EA\u52D5\u8A18\u9304\uFF0C\u7CBE\u5EA6\u7D04 \xB15 \u5206\u9418\uFF09`,
      url: SITE_URL,
      source: "dosing"
    });
  }, "stopEvent");
  if (prev === null) {
    if (cur === "A" || cur === "B")
      startEvent(cur, true);
  } else if (prev === cur) {
    if ((cur === "A" || cur === "B") && !open)
      startEvent(cur, true);
    if (cur === "STOP")
      open = null;
  } else {
    if (prev === "A" || prev === "B")
      stopEvent(prev);
    if (cur === "A" || cur === "B")
      startEvent(cur, false);
  }
  const nextState = {
    activePump: cur,
    openEvent: open,
    reliable: true,
    lastSeenAt: now.toISOString(),
    lastDosing: dosing
  };
  const stale = !state.lastSeenAt || now.getTime() - Date.parse(state.lastSeenAt) > 15 * 60 * 1e3;
  if (transitions.length) {
    await safePut(kv, "meta:dosing-events", JSON.stringify(events.slice(-100)), log);
  }
  if (transitions.length || stateSignature(state) !== stateSignature(nextState) || stale) {
    await safePut(kv, "meta:dosing-state", JSON.stringify(nextState), log);
  }
  let pushed = 0;
  if (sendTo) {
    for (const item of pushes) {
      for (const t of targets)
        pushed += (await sendTo(item, t)).sent;
      log.info(`[dosing] \u63A8\u64AD ${item.title}`);
    }
  }
  return { ok: true, reliable: true, dosing, state: nextState, events: events.slice(-100), pushed, transitions };
}
__name(runDosingCheck, "runDosingCheck");

// src/mis.js
var CODE_RE = /^(tse|otc)_([0-9A-Za-z]{4,6})$/;
var BARE_RE = /^[0-9A-Za-z]{4,6}$/;
function parseMisCodes(param) {
  if (!param)
    return null;
  const parts = param.split(",").map((s) => s.trim()).filter(Boolean);
  if (!parts.length || parts.length > 20)
    return null;
  const channels = [];
  for (const p of parts) {
    if (CODE_RE.test(p))
      channels.push(`${p}.tw`);
    else if (BARE_RE.test(p))
      channels.push(`tse_${p}.tw`);
    else
      return null;
  }
  return channels;
}
__name(parseMisCodes, "parseMisCodes");
async function fetchMis(codesParam, fetchFn = fetch, now = /* @__PURE__ */ new Date()) {
  const channels = parseMisCodes(codesParam);
  if (!channels)
    return { ok: false, error: "invalid codes", status: 400 };
  const url = `https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=${channels.join("|")}&json=1&delay=0&_=${now.getTime()}`;
  let res;
  try {
    res = await fetchFn(url, {
      headers: {
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
        referer: "https://mis.twse.com.tw/stock/index.jsp",
        accept: "application/json, text/plain, */*"
      },
      signal: AbortSignal.timeout(1e4)
    });
  } catch (e) {
    return { ok: false, error: `mis fetch failed: ${e && e.message || e}`, status: 502 };
  }
  if (!res.ok)
    return { ok: false, error: `mis http ${res.status}`, status: 502 };
  let data;
  try {
    data = await res.json();
  } catch (e) {
    return { ok: false, error: "mis invalid json", status: 502 };
  }
  const quotes = Array.isArray(data && data.msgArray) ? data.msgArray : [];
  return { ok: true, quotes, fetchedAt: now.toISOString(), rtmessage: data.rtmessage || null };
}
__name(fetchMis, "fetchMis");

// src/stocks.js
var CODE_HASH_KEY = "meta:stocks-code-hash";
var SNAPSHOT_KEY = "meta:stocks-snapshot";
var FAIL_KEY = "meta:stocks-fail";
var FAIL_WINDOW_MS = 15 * 60 * 1e3;
var FAIL_LIMIT = 10;
var MAX_SNAPSHOT_BYTES = 200 * 1024;
async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(sha256Hex, "sha256Hex");
function validCode(code) {
  return typeof code === "string" && code.length >= 6 && code.length <= 128;
}
__name(validCode, "validCode");
async function readFail(kv, now) {
  try {
    const f = JSON.parse(await kv.get(FAIL_KEY) || "null");
    if (f && now - f.windowStart < FAIL_WINDOW_MS)
      return f;
  } catch (e) {
  }
  return null;
}
__name(readFail, "readFail");
async function verifyCode(kv, code, now = Date.now()) {
  const fail = await readFail(kv, now);
  if (fail && fail.count >= FAIL_LIMIT) {
    return { ok: false, status: 429, error: "too many attempts" };
  }
  const stored = await kv.get(CODE_HASH_KEY);
  const hash = validCode(code) ? await sha256Hex(code) : "";
  if (!stored || hash !== stored) {
    const next = fail ? { count: fail.count + 1, windowStart: fail.windowStart } : { count: 1, windowStart: now };
    try {
      await kv.put(FAIL_KEY, JSON.stringify(next));
    } catch (e) {
    }
    return { ok: false, status: 401, error: "unauthorized" };
  }
  try {
    if (await kv.get(FAIL_KEY))
      await kv.delete(FAIL_KEY);
  } catch (e) {
  }
  return { ok: true };
}
__name(verifyCode, "verifyCode");
async function stocksStatus(kv) {
  return { ok: true, codeSet: !!await kv.get(CODE_HASH_KEY) };
}
__name(stocksStatus, "stocksStatus");
async function setStocksCode(kv, code) {
  if (!validCode(code))
    return { ok: false, status: 400, error: "code must be at least 6 characters" };
  if (await kv.get(CODE_HASH_KEY))
    return { ok: false, status: 409, error: "code already set" };
  await kv.put(CODE_HASH_KEY, await sha256Hex(code));
  return { ok: true, codeSet: true };
}
__name(setStocksCode, "setStocksCode");
async function getStocksData(kv, code, now = Date.now()) {
  const v = await verifyCode(kv, code, now);
  if (!v.ok)
    return v;
  let snapshot = null;
  try {
    snapshot = JSON.parse(await kv.get(SNAPSHOT_KEY) || "null");
  } catch (e) {
  }
  return { ok: true, snapshot };
}
__name(getStocksData, "getStocksData");
function validateSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot))
    return false;
  if (!Array.isArray(snapshot.stocks) || snapshot.stocks.length > 50)
    return false;
  for (const s of snapshot.stocks) {
    if (!s || typeof s.code !== "string" || !/^[0-9A-Za-z]{4,6}$/.test(s.code))
      return false;
  }
  return JSON.stringify(snapshot).length <= MAX_SNAPSHOT_BYTES;
}
__name(validateSnapshot, "validateSnapshot");
async function putStocksSnapshot(kv, code, snapshot, now = Date.now()) {
  const bootstrap = !await kv.get(CODE_HASH_KEY) && !await kv.get(SNAPSHOT_KEY);
  if (!bootstrap) {
    const v = await verifyCode(kv, code, now);
    if (!v.ok)
      return v;
  }
  if (!validateSnapshot(snapshot))
    return { ok: false, status: 400, error: "invalid snapshot" };
  await kv.put(SNAPSHOT_KEY, JSON.stringify(snapshot));
  return { ok: true, stocks: snapshot.stocks.length };
}
__name(putStocksSnapshot, "putStocksSnapshot");

// src/webpush.js
function base64UrlEncode(bytes) {
  const bin = String.fromCharCode(...new Uint8Array(bytes));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
__name(base64UrlEncode, "base64UrlEncode");
function base64UrlDecode(str) {
  const pad = "=".repeat((4 - str.length % 4) % 4);
  const bin = atob(str.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++)
    out[i] = bin.charCodeAt(i);
  return out;
}
__name(base64UrlDecode, "base64UrlDecode");
var enc = new TextEncoder();
var concat = /* @__PURE__ */ __name((...arrays) => {
  const total = arrays.reduce((n, a) => n + a.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const a of arrays) {
    out.set(a, off);
    off += a.length;
  }
  return out;
}, "concat");
async function importVapidPrivateKey(publicKeyB64, privateKeyB64) {
  const pub = base64UrlDecode(publicKeyB64);
  if (pub.length !== 65 || pub[0] !== 4)
    throw new Error("VAPID_PUBLIC_KEY \u683C\u5F0F\u932F\u8AA4\uFF08\u61C9\u70BA 65 bytes \u672A\u58D3\u7E2E P-256 \u516C\u9470\u7684 base64url\uFF09");
  return crypto.subtle.importKey(
    "jwk",
    {
      kty: "EC",
      crv: "P-256",
      x: base64UrlEncode(pub.slice(1, 33)),
      y: base64UrlEncode(pub.slice(33, 65)),
      d: privateKeyB64
    },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );
}
__name(importVapidPrivateKey, "importVapidPrivateKey");
async function createVapidJwt({ endpoint, subject, publicKey, privateKey, expiresInSec = 12 * 3600, now = Date.now() }) {
  const aud = new URL(endpoint).origin;
  const header = base64UrlEncode(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = base64UrlEncode(enc.encode(JSON.stringify({
    aud,
    exp: Math.floor(now / 1e3) + expiresInSec,
    sub: subject
  })));
  const signingInput = `${header}.${claims}`;
  const key = await importVapidPrivateKey(publicKey, privateKey);
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    enc.encode(signingInput)
  );
  return `${signingInput}.${base64UrlEncode(signature)}`;
}
__name(createVapidJwt, "createVapidJwt");
async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info },
    key,
    length * 8
  );
  return new Uint8Array(bits);
}
__name(hkdf, "hkdf");
async function encryptPayload({ subscription, payload }) {
  const uaPublic = base64UrlDecode(subscription.keys.p256dh);
  const authSecret = base64UrlDecode(subscription.keys.auth);
  if (uaPublic.length !== 65)
    throw new Error("\u8A02\u95B1 p256dh \u683C\u5F0F\u932F\u8AA4");
  if (authSecret.length !== 16)
    throw new Error("\u8A02\u95B1 auth \u683C\u5F0F\u932F\u8AA4");
  const ephemeral = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"]
  );
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", ephemeral.publicKey));
  const uaKey = await crypto.subtle.importKey(
    "raw",
    uaPublic,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    []
  );
  const sharedSecret = new Uint8Array(await crypto.subtle.deriveBits(
    { name: "ECDH", public: uaKey },
    ephemeral.privateKey,
    256
  ));
  const keyInfo = concat(enc.encode("WebPush: info\0"), uaPublic, asPublic);
  const ikm = await hkdf(authSecret, sharedSecret, keyInfo, 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const plaintext = concat(enc.encode(payload), new Uint8Array([2]));
  const aesKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce, tagLength: 128 },
    aesKey,
    plaintext
  ));
  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096);
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, ciphertext);
}
__name(encryptPayload, "encryptPayload");
async function sendWebPush({ subscription, payload, vapid, ttlSec = 3600, urgency = "high", fetchFn = fetch }) {
  const body = await encryptPayload({ subscription, payload });
  const jwt = await createVapidJwt({
    endpoint: subscription.endpoint,
    subject: vapid.subject,
    publicKey: vapid.publicKey,
    privateKey: vapid.privateKey
  });
  return fetchFn(subscription.endpoint, {
    method: "POST",
    headers: {
      "content-encoding": "aes128gcm",
      "content-type": "application/octet-stream",
      ttl: String(ttlSec),
      urgency,
      authorization: `vapid t=${jwt}, k=${vapid.publicKey}`
    },
    body
  });
}
__name(sendWebPush, "sendWebPush");

// src/index.js
var ALLOWED_ORIGINS = [
  "https://wayehung.github.io",
  "https://park-monitor-332de.web.app",
  "https://park-monitor-332de.firebaseapp.com"
];
var SITE_URL2 = "https://wayehung.github.io/park-monitor/";
function isAllowedOrigin(request) {
  return ALLOWED_ORIGINS.includes(request.headers.get("origin"));
}
__name(isAllowedOrigin, "isAllowedOrigin");
function corsHeaders(request) {
  const origin = request.headers.get("origin");
  if (!ALLOWED_ORIGINS.includes(origin))
    return {};
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type, x-threshold-code",
    vary: "Origin"
  };
}
__name(corsHeaders, "corsHeaders");
function json(request, data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...corsHeaders(request) }
  });
}
__name(json, "json");
async function subscriptionKvKey(endpoint) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint));
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `sub:${hex}`;
}
__name(subscriptionKvKey, "subscriptionKvKey");
function validateSubscription(sub) {
  if (!sub || typeof sub.endpoint !== "string")
    return "\u7F3A\u5C11 endpoint";
  let url;
  try {
    url = new URL(sub.endpoint);
  } catch {
    return "endpoint \u4E0D\u662F\u6709\u6548 URL";
  }
  if (url.protocol !== "https:")
    return "endpoint \u5FC5\u9808\u662F https";
  if (!sub.keys || typeof sub.keys.p256dh !== "string" || typeof sub.keys.auth !== "string") {
    return "\u7F3A\u5C11 keys.p256dh / keys.auth";
  }
  return null;
}
__name(validateSubscription, "validateSubscription");
async function getVapid(env) {
  const subject = env.VAPID_SUBJECT || SITE_URL2;
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
    return { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject };
  }
  const stored = await env.SUBSCRIPTIONS.get("meta:vapid");
  if (stored) {
    const k = JSON.parse(stored);
    return { publicKey: k.publicKey, privateKey: k.privateKey, subject };
  }
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"]
  );
  const publicKey = base64UrlEncode(await crypto.subtle.exportKey("raw", pair.publicKey));
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const keys = { publicKey, privateKey: jwk.d };
  await env.SUBSCRIPTIONS.put("meta:vapid", JSON.stringify(keys));
  return { ...keys, subject };
}
__name(getVapid, "getVapid");
async function broadcast(env, payloadObject) {
  const subs = await listSubscriptions(env.SUBSCRIPTIONS);
  const payload = JSON.stringify(payloadObject);
  let sent = 0;
  let removed = 0;
  for (const { kvKey, subscription } of subs) {
    try {
      const res = await sendWebPush({ subscription, payload, vapid: await getVapid(env) });
      if (res.status === 404 || res.status === 410) {
        await env.SUBSCRIPTIONS.delete(kvKey);
        removed++;
      } else if (res.ok || res.status === 201) {
        sent++;
      } else {
        console.warn(`[push] endpoint \u56DE ${res.status}`);
      }
    } catch (e) {
      console.warn(`[push] \u767C\u9001\u5931\u6557: ${e && e.message || e}`);
    }
  }
  return { sent, removed, total: subs.length };
}
__name(broadcast, "broadcast");
function makeSendTo(env) {
  return async (item, { kvKey, subscription }) => {
    const payload = JSON.stringify({
      title: item.source === "water" || item.source === "system" || item.source === "dosing" ? item.title : item.source === "ncdr" ? `\u26A0\uFE0F ${item.title}` : "\u{1F6A8} \u5712\u5340\u4E8B\u6545\u901A\u5831",
      body: (item.body || item.title).slice(0, 180),
      url: item.url || SITE_URL2,
      tag: item.id
    });
    try {
      const res = await sendWebPush({ subscription, payload, vapid: await getVapid(env) });
      if (res.status === 404 || res.status === 410) {
        await env.SUBSCRIPTIONS.delete(kvKey);
        return { sent: 0, removed: 1 };
      }
      return { sent: res.ok || res.status === 201 ? 1 : 0, removed: 0 };
    } catch (e) {
      console.warn(`[push] \u767C\u9001\u5931\u6557: ${e && e.message || e}`);
      return { sent: 0, removed: 0 };
    }
  };
}
__name(makeSendTo, "makeSendTo");
async function handleFetch(request, env) {
  const url = new URL(request.url);
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }
  if (request.method === "GET" && url.pathname === "/health") {
    const subs = await listSubscriptions(env.SUBSCRIPTIONS);
    return json(request, { ok: true, time: (/* @__PURE__ */ new Date()).toISOString(), subscriptions: subs.length });
  }
  if (request.method === "GET" && url.pathname === "/water") {
    try {
      const water = await fetchWater();
      let daily = null;
      try {
        daily = JSON.parse(await env.SUBSCRIPTIONS.get("meta:water-daily") || "null");
        const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(/* @__PURE__ */ new Date());
        if (!daily || daily.date !== today) {
          const carried = daily && Array.isArray(daily.events) ? daily.events.filter((e) => e && !e.recoveredAt) : [];
          daily = { date: today, events: carried };
        }
      } catch (e) {
      }
      let thresholds = WATER_THRESHOLDS;
      try {
        thresholds = validateThresholds(JSON.parse(await env.SUBSCRIPTIONS.get("meta:water-thresholds") || "null")) || WATER_THRESHOLDS;
      } catch (e) {
      }
      return json(request, { ok: true, water, alerts: waterAlerts(water, thresholds).map((a) => a.title), thresholds, daily });
    } catch (e) {
      let water = null;
      try {
        water = JSON.parse(await env.SUBSCRIPTIONS.get("meta:last-water") || "null");
      } catch (e2) {
      }
      return json(request, { ok: false, water, error: "water source unavailable" }, water ? 200 : 502);
    }
  }
  if (request.method === "POST" && url.pathname === "/thresholds") {
    if (!isAllowedOrigin(request)) {
      return json(request, { error: "origin not allowed" }, 403);
    }
    let body;
    try {
      body = await request.json();
    } catch (e) {
      return json(request, { error: "invalid json" }, 400);
    }
    const thresholds = validateThresholds(body);
    if (!thresholds)
      return json(request, { error: "invalid thresholds" }, 400);
    await env.SUBSCRIPTIONS.put("meta:water-thresholds", JSON.stringify(thresholds));
    return json(request, { ok: true, thresholds });
  }
  if (request.method === "GET" && url.pathname === "/dosing") {
    try {
      const subs = await listSubscriptions(env.SUBSCRIPTIONS);
      const r = await runDosingCheck({ kv: env.SUBSCRIPTIONS, subscriptions: subs, sendTo: makeSendTo(env) });
      return json(request, {
        ok: r.ok,
        reliable: r.reliable,
        dosing: r.dosing,
        openEvent: r.state.openEvent || null,
        events: (r.events || []).slice(-50),
        ...r.ok ? {} : { error: r.error }
      }, r.ok ? 200 : 502);
    } catch (e) {
      let state = {}, events = [];
      try {
        state = JSON.parse(await env.SUBSCRIPTIONS.get("meta:dosing-state") || "{}");
      } catch (err) {
      }
      try {
        events = JSON.parse(await env.SUBSCRIPTIONS.get("meta:dosing-events") || "[]");
      } catch (err) {
      }
      return json(request, {
        ok: false,
        reliable: false,
        dosing: state.lastDosing || null,
        openEvent: state.openEvent || null,
        events: events.slice(-50),
        error: "dosing check failed"
      }, 200);
    }
  }
  if (request.method === "GET" && url.pathname === "/duty-log") {
    const today = taipeiDateKey(/* @__PURE__ */ new Date());
    const date = url.searchParams.get("date") || today;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || taipeiDateKey(`${date}T12:00:00+08:00`) !== date || date > today) {
      return json(request, { ok: false, error: "invalid date" }, 400);
    }
    return json(request, await buildDutyLog(env.SUBSCRIPTIONS, date));
  }
  if (request.method === "GET" && url.pathname === "/mis") {
    const r = await fetchMis(url.searchParams.get("codes"));
    return json(request, r, r.ok ? 200 : r.status || 502);
  }
  if (url.pathname.startsWith("/stocks/")) {
    if (!isAllowedOrigin(request)) {
      return json(request, { error: "origin not allowed" }, 403);
    }
    if (request.method === "GET" && url.pathname === "/stocks/status") {
      return json(request, await stocksStatus(env.SUBSCRIPTIONS));
    }
    if (request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch (e) {
        return json(request, { error: "invalid json" }, 400);
      }
      let r = null;
      if (url.pathname === "/stocks/set-code")
        r = await setStocksCode(env.SUBSCRIPTIONS, body && body.code);
      else if (url.pathname === "/stocks/data")
        r = await getStocksData(env.SUBSCRIPTIONS, body && body.code);
      else if (url.pathname === "/stocks/snapshot")
        r = await putStocksSnapshot(env.SUBSCRIPTIONS, body && body.code, body && body.snapshot);
      if (r)
        return json(request, r, r.ok ? 200 : r.status || 400);
    }
    return json(request, { error: "not found" }, 404);
  }
  if (request.method === "GET" && url.pathname === "/alerts") {
    let items = [];
    try {
      items = JSON.parse(await env.SUBSCRIPTIONS.get("meta:last-incidents") || "[]");
    } catch (e) {
    }
    return json(request, { ok: true, items });
  }
  if (request.method === "GET" && url.pathname === "/vapid-public-key") {
    const vapid = await getVapid(env);
    return json(request, { publicKey: vapid.publicKey });
  }
  if (request.method === "POST" && (url.pathname === "/subscribe" || url.pathname === "/unsubscribe")) {
    if (!isAllowedOrigin(request)) {
      return json(request, { error: "origin not allowed" }, 403);
    }
    let body;
    try {
      body = await request.json();
    } catch {
      return json(request, { error: "JSON \u683C\u5F0F\u932F\u8AA4" }, 400);
    }
    const sub = body && body.subscription ? body.subscription : body;
    const parks = body && body.parks && Array.isArray(body.parks.keywords) ? {
      label: String(body.parks.label || "").slice(0, 60),
      keywords: body.parks.keywords.filter((k) => typeof k === "string" && k).slice(0, 8),
      counties: Array.isArray(body.parks.counties) ? body.parks.counties.filter((c) => typeof c === "string" && c).slice(0, 4) : []
    } : null;
    const problem = validateSubscription(sub);
    if (problem)
      return json(request, { error: problem }, 400);
    const kvKey = await subscriptionKvKey(sub.endpoint);
    if (url.pathname === "/subscribe") {
      await env.SUBSCRIPTIONS.put(kvKey, JSON.stringify({
        endpoint: sub.endpoint,
        keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
        ...parks ? { parks } : {}
      }));
      return json(request, { ok: true, subscribed: true });
    }
    await env.SUBSCRIPTIONS.delete(kvKey);
    return json(request, { ok: true, subscribed: false });
  }
  if (request.method === "POST" && url.pathname === "/test-push") {
    if (env.ADMIN_TOKEN && request.headers.get("x-admin-token") !== env.ADMIN_TOKEN) {
      return json(request, { error: "unauthorized" }, 401);
    }
    if (!env.ADMIN_TOKEN) {
      const last = await env.SUBSCRIPTIONS.get("meta:last-test-push");
      if (last && Date.now() - Number(last) < 5 * 60 * 1e3) {
        return json(request, { error: "\u6E2C\u8A66\u63A8\u64AD\u51B7\u537B\u4E2D\uFF0C\u8ACB\u7A0D\u5F8C\u518D\u8A66" }, 429);
      }
      await env.SUBSCRIPTIONS.put("meta:last-test-push", String(Date.now()));
    }
    const result = await broadcast(env, {
      title: "\u5712\u5340\u76E3\u63A7\u6E2C\u8A66\u901A\u77E5",
      body: "\u63A8\u64AD\u8A2D\u5B9A\u6210\u529F\uFF0C\u4E4B\u5F8C\u5927\u6B66\u5D19/\u745E\u82B3\u6709\u7B26\u5408\u689D\u4EF6\u7684\u4E8B\u6545\u6703\u901A\u77E5\u4F60\u3002",
      url: SITE_URL2,
      tag: "park-monitor-test"
    });
    return json(request, { ok: true, ...result });
  }
  return json(request, { error: "not found" }, 404);
}
__name(handleFetch, "handleFetch");
var src_default = {
  fetch: handleFetch,
  async scheduled(event, env, ctx) {
    const subs = await listSubscriptions(env.SUBSCRIPTIONS);
    const sendTo = makeSendTo(env);
    ctx.waitUntil(Promise.all([
      runPoll({ kv: env.SUBSCRIPTIONS, subscriptions: subs, sendTo }).then((r) => console.info(`[cron] fetched=${r.fetched} matched=${r.matched} pushed=${r.pushed} seeded=${r.seeded}`)),
      runWaterCheck({ kv: env.SUBSCRIPTIONS, subscriptions: subs, sendTo }).then((r) => console.info(`[cron-water] ok=${r.ok} alerts=${(r.alerts || []).join(",")} pushed=${r.pushed}`)),
      runDosingCheck({ kv: env.SUBSCRIPTIONS, subscriptions: subs, sendTo }).then((r) => console.info(`[cron-dosing] ok=${r.ok} reliable=${r.reliable} active=${r.dosing ? r.dosing.activePump : "-"} transitions=${(r.transitions || []).map((t) => t.type + ":" + t.machine).join(",")} pushed=${r.pushed}`))
    ]));
  }
};
export {
  src_default as default,
  handleFetch,
  subscriptionKvKey,
  validateSubscription
};
