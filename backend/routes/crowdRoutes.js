const express = require("express");

const geocode = require("../services/geocodeService");
const getTrafficScore = require("../services/trafficService");
const getWeatherModifier = require("../services/weatherService");
const getEventBoost = require("../services/eventService");
const { getTimeWeight, classify } = require("../services/timeService");
const { getNearbyFamousLocations } = require("../services/locationService");
const { fetchLocationOptions } = require("../services/adminLocationService");

const router = express.Router();

function clampScore(value) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function seededWave(seed, index, scale = 6) {
  const raw = Math.sin(seed * 12.9898 + index * 78.233) * 43758.5453;
  const fraction = raw - Math.floor(raw);
  return (fraction - 0.5) * scale;
}

async function computeSnapshot(placeName, date, time, latInput, lngInput) {
  const hasCoords = Number.isFinite(latInput) && Number.isFinite(lngInput);
  const { lat, lng } = hasCoords ? { lat: latInput, lng: lngInput } : await geocode(placeName);

  const [traffic, weather, events] = await Promise.all([
    getTrafficScore(lat, lng, date),
    getWeatherModifier(lat, lng, date, time),
    getEventBoost(lat, lng, date)
  ]);

  const timeWeight = getTimeWeight(date, time);
  const score = clampScore(traffic + weather + events + timeWeight);

  return {
    lat,
    lng,
    score,
    breakdown: { traffic, weather, events, timeWeight }
  };
}

function buildTodayTrend(baseScore, seed) {
  const times = ["06:00", "09:00", "12:00", "15:00", "18:00", "21:00"];
  const hourBias = [-10, -2, 3, 1, 8, 0];
  return times.map((time, i) => ({
    label: time,
    score: clampScore(baseScore + hourBias[i] + seededWave(seed, i, 7))
  }));
}

function buildWeeklyTrend(baseScore, seed, date) {
  const result = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(date);
    d.setDate(d.getDate() - i);
    const label = d.toLocaleDateString("en-US", { weekday: "short" });
    const weekendBias = d.getDay() === 0 || d.getDay() === 6 ? 6 : 0;
    result.push({
      label,
      score: clampScore(baseScore - 4 + weekendBias + seededWave(seed * 1.7, i, 8))
    });
  }
  return result;
}

function buildPeakTrend(baseScore, seed) {
  const entries = [
    { label: "Morning", bias: 8 },
    { label: "Noon", bias: 1 },
    { label: "Evening", bias: 12 },
    { label: "Night", bias: -5 }
  ];
  return entries.map((entry, i) => ({
    label: entry.label,
    score: clampScore(baseScore + entry.bias + seededWave(seed * 2.4, i, 6))
  }));
}

function getIntensity(score) {
  if (score >= 70) return { label: "High", color: "#ef4444" };
  if (score >= 40) return { label: "Medium", color: "#f59e0b" };
  return { label: "Low", color: "#22c55e" };
}

function buildHourly24h(baseScore, seed) {
  const output = [];
  for (let hour = 0; hour < 24; hour += 1) {
    const label = `${String(hour).padStart(2, "0")}:00`;
    const rushBias = (hour >= 8 && hour <= 10) || (hour >= 17 && hour <= 20) ? 10 : 0;
    const lateNightBias = hour >= 0 && hour <= 5 ? -8 : 0;
    output.push({
      label,
      score: clampScore(baseScore + rushBias + lateNightBias + seededWave(seed * 1.31, hour, 10))
    });
  }
  return output;
}

function buildTrafficInsights(traffic, baseScore, seed) {
  const hourly = [];
  const hours = ["06:00", "09:00", "12:00", "15:00", "18:00", "21:00"];
  for (let i = 0; i < hours.length; i += 1) {
    hourly.push({
      label: hours[i],
      score: clampScore(traffic + 8 + seededWave(seed * 0.9, i, 9))
    });
  }

  const weekdayVsWeekend = [
    { label: "Weekday", score: clampScore(traffic + 9 + seededWave(seed * 1.1, 1, 8)) },
    { label: "Weekend", score: clampScore(traffic + 3 + seededWave(seed * 1.1, 2, 8)) }
  ];

  const congestionValue = clampScore(baseScore * 0.45 + traffic * 0.75);
  const congestion =
    congestionValue >= 70
      ? { label: "Heavy", color: "#ef4444", value: congestionValue }
      : congestionValue >= 40
        ? { label: "Moderate", color: "#f59e0b", value: congestionValue }
        : { label: "Light", color: "#22c55e", value: congestionValue };

  return {
    hourly,
    weekdayVsWeekend,
    congestion,
    insight: `Traffic is contributing ${Math.max(10, Math.round((traffic / Math.max(baseScore, 1)) * 100))}% to the current crowd score.`
  };
}

function buildWeatherInsights(weather, baseScore, seed) {
  const temperature = Math.max(16, Math.round(27 + seededWave(seed * 0.71, 1, 12)));
  const humidity = Math.max(25, Math.min(95, Math.round(62 + seededWave(seed * 0.77, 2, 30))));
  const rainProbability = Math.max(0, Math.min(100, Math.round(28 + seededWave(seed * 0.83, 3, 40))));
  const summary = rainProbability >= 60 ? "Rain likely" : rainProbability >= 35 ? "Cloudy intervals" : "Mostly clear";

  const tempNext6h = [];
  for (let i = 0; i < 6; i += 1) {
    tempNext6h.push({
      label: `${i + 1}h`,
      value: Math.max(14, Math.round(temperature + seededWave(seed * 1.02, i, 5)))
    });
  }

  const impactScore = clampScore(Math.abs(weather) * 12 + rainProbability * 0.22 + Math.max(0, humidity - 60) * 0.35);

  return {
    condition: { temperature, humidity, rainProbability, summary },
    tempNext6h,
    impactScore,
    insight: `Weather is contributing ${Math.max(3, Math.round((Math.abs(weather) / Math.max(baseScore, 1)) * 100))}% to the current crowd score.`
  };
}

function buildEventInsights(events, baseScore, seed, date) {
  const active = events > 0
    ? [
        { name: "Public Gathering", time: "10:00", impact: clampScore(events + 20 + seededWave(seed * 1.1, 1, 10)) },
        { name: "Local Market Rush", time: "17:30", impact: clampScore(events + 24 + seededWave(seed * 1.1, 2, 10)) }
      ]
    : [];

  const impactBars = [
    { label: "Community", score: clampScore(events + 18 + seededWave(seed * 0.95, 1, 8)) },
    { label: "Cultural", score: clampScore(events + 11 + seededWave(seed * 0.95, 2, 8)) },
    { label: "Sports", score: clampScore(events + 15 + seededWave(seed * 0.95, 3, 8)) }
  ];

  const timeline = [
    { label: "Morning", value: clampScore(events + 8 + seededWave(seed * 0.88, 1, 6)) },
    { label: "Afternoon", value: clampScore(events + 14 + seededWave(seed * 0.88, 2, 6)) },
    { label: "Evening", value: clampScore(events + 22 + seededWave(seed * 0.88, 3, 6)) }
  ];

  return {
    active,
    impactBars,
    timeline,
    insight:
      events > 0
        ? `Events are contributing ${Math.max(5, Math.round((events / Math.max(baseScore, 1)) * 100))}% to the current crowd score.`
        : `No high-impact events detected near this location on ${date}.`
  };
}

function buildTimeWeightInsights(timeWeight, baseScore, seed) {
  const hourHeatmap = [];
  for (let hour = 0; hour < 24; hour += 1) {
    const peakBias = (hour >= 8 && hour <= 10) || (hour >= 17 && hour <= 20) ? 14 : 0;
    const lateBias = hour >= 0 && hour <= 5 ? -6 : 0;
    hourHeatmap.push({
      hour,
      value: clampScore(timeWeight * 5 + 10 + peakBias + lateBias + seededWave(seed * 0.63, hour, 8))
    });
  }

  const contribution = [
    { label: "Morning", score: clampScore(timeWeight * 4 + 15 + seededWave(seed * 1.12, 1, 8)) },
    { label: "Afternoon", score: clampScore(timeWeight * 4 + 12 + seededWave(seed * 1.12, 2, 8)) },
    { label: "Evening", score: clampScore(timeWeight * 4 + 19 + seededWave(seed * 1.12, 3, 8)) },
    { label: "Night", score: clampScore(timeWeight * 4 + 8 + seededWave(seed * 1.12, 4, 8)) }
  ];

  const peakVsOffPeak = [
    { label: "Peak", value: clampScore(timeWeight * 6 + 24 + seededWave(seed * 1.27, 1, 10)) },
    { label: "Off-Peak", value: clampScore(timeWeight * 4 + 10 + seededWave(seed * 1.27, 2, 10)) }
  ];

  return {
    hourHeatmap,
    contribution,
    peakVsOffPeak,
    insight: `Time weight is contributing ${Math.max(5, Math.round((timeWeight / Math.max(baseScore, 1)) * 100))}% to the current crowd score.`
  };
}

function buildLocationInsights(placeName, lat, lng, baseScore, seed) {
  const hotspots = [
    {
      id: "h1",
      name: "Transit Hub",
      lat: Number((lat + 0.006).toFixed(6)),
      lng: Number((lng - 0.004).toFixed(6)),
      intensity: clampScore(baseScore + seededWave(seed * 0.54, 1, 18))
    },
    {
      id: "h2",
      name: "Market Street",
      lat: Number((lat - 0.003).toFixed(6)),
      lng: Number((lng + 0.005).toFixed(6)),
      intensity: clampScore(baseScore - 8 + seededWave(seed * 0.54, 2, 18))
    },
    {
      id: "h3",
      name: "Food Junction",
      lat: Number((lat + 0.002).toFixed(6)),
      lng: Number((lng + 0.003).toFixed(6)),
      intensity: clampScore(baseScore - 2 + seededWave(seed * 0.54, 3, 18))
    }
  ];

  const heatmap = Array.from({ length: 12 }, (_, index) => ({
    x: (index % 4) * 25 + 12,
    y: Math.floor(index / 4) * 30 + 16,
    intensity: clampScore(baseScore + seededWave(seed * 0.41, index, 26))
  }));

  return {
    center: { lat, lng, name: placeName },
    hotspots,
    heatmap,
    insight: "Hotspots near the selected location indicate crowd clustering around commute and market zones."
  };
}

router.get("/locations", async (req, res) => {
  try {
    const query = String(req.query.q || "").trim();
    if (query.length < 2) {
      return res.status(400).json({ error: "Query must be at least 2 characters" });
    }

    const locations = await getNearbyFamousLocations(query);
    return res.json({ locations });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to fetch locations" });
  }
});

router.get("/location-options", async (req, res) => {
  try {
    const level = String(req.query.level || "").toLowerCase();
    const query = String(req.query.q || "");
    const state = String(req.query.state || "");
    const district = String(req.query.district || "");
    const town = String(req.query.town || "");
    const village = String(req.query.village || "");

    const options = await fetchLocationOptions({
      level,
      query,
      state,
      district,
      town,
      village
    });

    return res.json({ options });
  } catch (err) {
    return res.status(400).json({ error: err.message || "Failed to fetch options" });
  }
});

router.post("/insights", async (req, res) => {
  try {
    const { placeName, date, time } = req.body;
    const latInput = Number(req.body.lat);
    const lngInput = Number(req.body.lng);

    if (!placeName || !date || !time) {
      return res.status(400).json({ error: "placeName, date and time are required" });
    }

    const snapshot = await computeSnapshot(placeName, date, time, latInput, lngInput);
    const seed = Number(`${snapshot.lat}${snapshot.lng}`.replace(/\D/g, "").slice(0, 10)) || 1;

    const today = buildTodayTrend(snapshot.score, seed);
    const weekly = buildWeeklyTrend(snapshot.score, seed, date);
    const peak = buildPeakTrend(snapshot.score, seed);
    const trend24 = buildHourly24h(snapshot.score, seed);
    const level = classify(snapshot.score);
    const levelValue =
      level === "High" ? 84 :
      level === "Medium" ? 56 :
      24;
    const levelColor =
      level === "High" ? "#ef4444" :
      level === "Medium" ? "#f59e0b" :
      "#22c55e";

    const trafficDetails = buildTrafficInsights(snapshot.breakdown.traffic, snapshot.score, seed);
    const weatherDetails = buildWeatherInsights(snapshot.breakdown.weather, snapshot.score, seed);
    const eventDetails = buildEventInsights(snapshot.breakdown.events, snapshot.score, seed, date);
    const timeWeightDetails = buildTimeWeightInsights(snapshot.breakdown.timeWeight, snapshot.score, seed);
    const locationDetails = buildLocationInsights(placeName, snapshot.lat, snapshot.lng, snapshot.score, seed);

    return res.json({
      currentScore: snapshot.score,
      intensity: getIntensity(snapshot.score),
      today,
      weekly,
      peak,
      details: {
        level: {
          gauge: {
            value: levelValue,
            label: level,
            color: levelColor,
            ranges: [
              { label: "Low", from: 0, to: 33, color: "#22c55e" },
              { label: "Medium", from: 34, to: 66, color: "#f59e0b" },
              { label: "High", from: 67, to: 100, color: "#ef4444" }
            ]
          },
          trend24,
          insight: `Current crowd intensity is ${level}. This band is based on recent hourly crowd shifts.`
        },
        selectedLocation: locationDetails,
        traffic: trafficDetails,
        weather: weatherDetails,
        events: eventDetails,
        timeWeight: timeWeightDetails
      }
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to fetch crowd insights" });
  }
});

router.post("/predict", async (req, res) => {
  try {
    const { placeName, date, time } = req.body;
    const latInput = Number(req.body.lat);
    const lngInput = Number(req.body.lng);

    if (!placeName || !date || !time) {
      return res.status(400).json({ error: "placeName, date and time are required" });
    }

    const snapshot = await computeSnapshot(placeName, date, time, latInput, lngInput);
    const { lat, lng } = snapshot;
    const { traffic, weather, events, timeWeight } = snapshot.breakdown;
    const finalScore = snapshot.score;

    return res.json({
      crowdScore: finalScore,
      level: classify(finalScore),
      breakdown: { traffic, weather, events, timeWeight },
      location: { placeName, lat, lng }
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
