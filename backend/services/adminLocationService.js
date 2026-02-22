const axios = require("axios");

const INDIA_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  "Andaman and Nicobar Islands",
  "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Jammu and Kashmir",
  "Ladakh",
  "Lakshadweep",
  "Puducherry"
];

function normalize(value) {
  return String(value || "").trim();
}

function dedupe(items) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    const name = normalize(item);
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

function getNameFromAddress(level, address) {
  if (!address) return "";
  if (level === "state") return address.state || "";
  if (level === "district") return address.state_district || address.county || "";
  if (level === "town") return address.city || address.town || address.municipality || address.suburb || "";
  if (level === "village") return address.village || address.hamlet || address.locality || address.suburb || "";
  return "";
}

function buildQuery({ level, query, state, district, town, village }) {
  const q = normalize(query);
  const s = normalize(state);
  const d = normalize(district);
  const t = normalize(town);
  const v = normalize(village);

  if (level === "state") return `${q} state india`.trim();
  if (level === "district") return `${q} district ${s} india`.trim();
  if (level === "town") return `${q} ${d} ${s} india`.trim();
  if (level === "village") return `${q} village ${t || d} ${s} india`.trim();
  return "";
}

function buildFallbackQueries({ level, query, state, district, town }) {
  const q = normalize(query);
  const s = normalize(state);
  const d = normalize(district);
  const t = normalize(town);

  if (level === "state") return [`${q} state india`.trim()];
  if (level === "district") {
    return dedupe([
      `${q} district ${s} india`.trim(),
      `${q} ${s} india`.trim(),
      `${q} india`.trim()
    ]);
  }
  if (level === "town") {
    return dedupe([
      `${q} ${d} ${s} india`.trim(),
      `${q} ${s} india`.trim(),
      `${q} ${d} india`.trim(),
      `${q} india`.trim()
    ]);
  }
  if (level === "village") {
    return dedupe([
      `${q} village ${t || d} ${s} india`.trim(),
      `${q} ${t || d} ${s} india`.trim(),
      `${q} ${s} india`.trim(),
      `${q} india`.trim()
    ]);
  }
  return [];
}

async function fetchNamesFromNominatim(level, query) {
  if (!query) return [];
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=jsonv2&addressdetails=1&limit=40&countrycodes=in`;
  const res = await axios.get(url, {
    headers: {
      "User-Agent": "crowd-predictor-app/1.0 (local-development)"
    }
  });
  const rows = Array.isArray(res.data) ? res.data : [];
  const names = rows.map((row) => getNameFromAddress(level, row.address));
  return dedupe(names);
}

async function fetchLocationOptions(params) {
  const level = normalize(params.level).toLowerCase();
  const valid = new Set(["state", "district", "town", "village"]);
  if (!valid.has(level)) {
    throw new Error("Invalid level. Use state, district, town, or village.");
  }

  if (level !== "state" && !normalize(params.state)) {
    throw new Error("State is required for this level.");
  }

  if (level === "town" && !normalize(params.district)) {
    throw new Error("District is required for town.");
  }

  if (level === "state") {
    const q = normalize(params.query).toLowerCase();
    const filtered = INDIA_STATES.filter((name) => name.toLowerCase().includes(q));
    if (filtered.length) return filtered.slice(0, 20);
  }

  const primary = buildQuery(params);
  const fallbacks = buildFallbackQueries(params);
  const candidates = dedupe([primary, ...fallbacks]);
  if (!candidates.length) return [];

  let merged = [];
  for (const candidate of candidates) {
    const names = await fetchNamesFromNominatim(level, candidate);
    merged = dedupe([...merged, ...names]);
    if (merged.length >= 20) break;
  }

  return merged.slice(0, 20);
}

module.exports = {
  fetchLocationOptions
};
