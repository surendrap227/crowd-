const axios = require("axios");
const geocode = require("./geocodeService");

function normalizeQuery(value) {
  return String(value || "").trim();
}

function isUsefulTitle(title) {
  const text = String(title || "").toLowerCase();
  if (!text) return false;

  const blocked = [
    "assembly constituency",
    "district",
    "taluk",
    "railway station",
    "ward",
    "municipal"
  ];

  return !blocked.some((word) => text.includes(word));
}

async function getNearbyFamousLocations(areaQuery) {
  const query = normalizeQuery(areaQuery);
  if (!query) return [];

  const { lat, lng } = await geocode(query);

  const url =
    `https://en.wikipedia.org/w/api.php?action=query&list=geosearch` +
    `&gscoord=${lat}|${lng}&gsradius=10000&gslimit=25&format=json`;

  const response = await axios.get(url, {
    headers: {
      "User-Agent": "crowd-predictor-app/1.0 (local-development)"
    }
  });

  const items = Array.isArray(response.data?.query?.geosearch) ? response.data.query.geosearch : [];
  const seen = new Set();
  const suggestions = [];

  for (const item of items) {
    const name = String(item?.title || "").trim();
    if (!name || !isUsefulTitle(name)) continue;

    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    suggestions.push({
      id: `wiki-${encodeURIComponent(key)}`,
      name,
      displayName: `${name}, ${query}`,
      lat: Number(item.lat),
      lng: Number(item.lon),
      distanceMeters: Number(item.dist || 0)
    });
  }

  if (!suggestions.length) {
    return [
      {
        id: `area-${encodeURIComponent(query.toLowerCase())}`,
        name: query,
        displayName: query,
        lat: Number(lat),
        lng: Number(lng),
        distanceMeters: 0
      }
    ];
  }

  return suggestions.slice(0, 10);
}

module.exports = {
  getNearbyFamousLocations
};
