const axios = require("axios");
let hasLoggedPredictHqAuthError = false;

function startAndEndUtc(date) {
  const start = `${date}T00:00:00Z`;
  const end = `${date}T23:59:59Z`;
  return { start, end };
}

function normalizeToken(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const unquoted = raw.replace(/^["']|["']$/g, "").trim();
  return unquoted;
}

function getTokenCandidates() {
  const fromPrimary = normalizeToken(process.env.PREDICTHQ_KEY);
  const fromAlt = normalizeToken(process.env.PREDICTHQ_API_TOKEN || process.env.EVENT_KEY);

  const candidates = [];
  for (const token of [fromPrimary, fromAlt]) {
    if (!token) continue;
    for (const part of token.split(",")) {
      const trimmed = normalizeToken(part);
      if (trimmed) candidates.push(trimmed);
    }
  }

  return Array.from(new Set(candidates));
}

function scoreEvents(events) {
  const topRank = Number(events[0]?.rank || 0);
  const strongCount = events.filter((e) => Number(e.rank || 0) >= 40).length;

  let boost = 0;
  if (topRank >= 80) boost += 18;
  else if (topRank >= 60) boost += 12;
  else if (topRank >= 40) boost += 8;
  else boost += 4;

  boost += Math.min(strongCount * 2, 12);
  return Math.min(boost, 30);
}

async function getEventBoost(lat, lng, date) {
  const tokens = getTokenCandidates();
  if (!tokens.length) return 0;

  try {
    const { start, end } = startAndEndUtc(date);
    const url = `https://api.predicthq.com/v1/events/?within=25km@${lat},${lng}&start.gte=${start}&start.lte=${end}&active.gte=${start}&active.lte=${end}&sort=rank&limit=20`;

    for (const token of tokens) {
      try {
        const res = await axios.get(url, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json"
          }
        });

        const events = Array.isArray(res.data?.results) ? res.data.results : [];
        if (!events.length) return 0;
        return scoreEvents(events);
      } catch (error) {
        const status = error?.response?.status;
        if (status && status !== 401 && status !== 403) throw error;
      }
    }

    throw new Error("PredictHQ unauthorized");
  } catch {
    if (!hasLoggedPredictHqAuthError) {
      hasLoggedPredictHqAuthError = true;
      console.warn("[PredictHQ] Event API unauthorized/unavailable. Verify active API token in PREDICTHQ_KEY.");
    }
    return 0;
  }
}

module.exports = getEventBoost;
