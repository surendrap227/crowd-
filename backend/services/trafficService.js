const axios = require("axios");

async function getTrafficScore(lat, lng, selectedDate) {
  const today = new Date().toDateString();
  const isToday = new Date(selectedDate).toDateString() === today;

  if (!isToday || !process.env.TOMTOM_KEY) return 40;

  try {
    const url = `https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json?point=${lat},${lng}&key=${process.env.TOMTOM_KEY}`;
    const res = await axios.get(url);

    const flow = res.data.flowSegmentData;
    if (!flow?.currentSpeed || !flow?.freeFlowSpeed) return 40;

    const ratio = flow.currentSpeed / flow.freeFlowSpeed;
    if (ratio < 0.5) return 70;
    if (ratio < 0.7) return 50;
    return 30;
  } catch {
    return 40;
  }
}

module.exports = getTrafficScore;
