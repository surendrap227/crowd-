const axios = require("axios");

async function geocodeWithTomTom(placeName) {
  if (!process.env.TOMTOM_KEY) {
    throw new Error("TOMTOM key missing");
  }

  const url = `https://api.tomtom.com/search/2/geocode/${encodeURIComponent(placeName)}.json?key=${process.env.TOMTOM_KEY}`;
  const response = await axios.get(url);

  if (!response.data.results || !response.data.results.length) {
    throw new Error("Location not found in TomTom");
  }

  const position = response.data.results[0].position;
  return { lat: position.lat, lng: position.lon };
}

async function geocodeWithNominatim(placeName) {
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(placeName)}&format=json&limit=1`;
  const response = await axios.get(url, {
    headers: {
      "User-Agent": "crowd-predictor-app/1.0"
    }
  });

  if (!response.data || !response.data.length) {
    throw new Error("Location not found");
  }

  return {
    lat: Number(response.data[0].lat),
    lng: Number(response.data[0].lon)
  };
}

async function geocode(placeName) {
  try {
    return await geocodeWithTomTom(placeName);
  } catch {
    return geocodeWithNominatim(placeName);
  }
}

module.exports = geocode;
