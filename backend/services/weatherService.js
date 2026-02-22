const axios = require("axios");

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function getConditionModifier(main) {
  const key = String(main || "").toLowerCase();
  if (key.includes("thunderstorm")) return 15;
  if (key.includes("rain")) return 12;
  if (key.includes("drizzle")) return 8;
  if (key.includes("snow")) return 10;
  if (key.includes("mist") || key.includes("fog") || key.includes("haze") || key.includes("smoke")) return 5;
  if (key.includes("clear")) return -2;
  return 0;
}

function getTemperatureModifier(temp) {
  if (typeof temp !== "number") return 0;
  if (temp >= 38) return -8;
  if (temp >= 34) return -5;
  if (temp >= 20 && temp <= 30) return 3;
  if (temp <= 10) return -3;
  return 0;
}

function getSeasonalFallbackModifier(dateString) {
  const month = new Date(`${dateString}T00:00:00`).getMonth() + 1;
  if (month >= 4 && month <= 6) return -4;
  if (month >= 10 && month <= 12) return 5;
  return 1;
}

function scoreWeatherSnapshot(snapshot) {
  const main = snapshot?.weather?.[0]?.main || "";
  const temp = snapshot?.main?.temp;
  const rainAmount = Number(snapshot?.rain?.["1h"] || snapshot?.rain?.["3h"] || 0);

  let modifier = 0;
  modifier += getConditionModifier(main);
  modifier += getTemperatureModifier(temp);
  if (rainAmount > 0) modifier += 4;

  return clamp(modifier, -10, 20);
}

async function fetchCurrentWeather(lat, lng, key) {
  const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lng}&appid=${key}&units=metric`;
  const res = await axios.get(url);
  return res.data;
}

async function fetchForecastWeather(lat, lng, key, date, time) {
  const target = new Date(`${date}T${time || "12:00"}:00`);
  const url = `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lng}&appid=${key}&units=metric`;
  const res = await axios.get(url);
  const items = Array.isArray(res.data?.list) ? res.data.list : [];
  if (!items.length) return null;

  let nearest = items[0];
  let bestDiff = Math.abs(new Date(nearest.dt_txt).getTime() - target.getTime());

  for (const item of items) {
    const diff = Math.abs(new Date(item.dt_txt).getTime() - target.getTime());
    if (diff < bestDiff) {
      bestDiff = diff;
      nearest = item;
    }
  }

  return nearest;
}

async function getWeatherModifier(lat, lng, date, time) {
  if (!process.env.WEATHER_KEY) return 0;

  try {
    const now = new Date();
    const target = new Date(`${date}T${time || "12:00"}:00`);
    const dayDiff = Math.floor((target.getTime() - now.getTime()) / (24 * 60 * 60 * 1000));

    if (dayDiff <= 1) {
      const current = await fetchCurrentWeather(lat, lng, process.env.WEATHER_KEY);
      return scoreWeatherSnapshot(current);
    }

    if (dayDiff <= 5) {
      const forecast = await fetchForecastWeather(lat, lng, process.env.WEATHER_KEY, date, time);
      if (forecast) {
        return scoreWeatherSnapshot(forecast);
      }
    }

    return getSeasonalFallbackModifier(date);
  } catch {
    return getSeasonalFallbackModifier(date);
  }
}

module.exports = getWeatherModifier;
