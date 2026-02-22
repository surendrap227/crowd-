function getTimeWeight(date, time) {
  const selected = new Date(`${date}T${time}`);
  const hour = selected.getHours();
  const day = selected.getDay();

  let score = 0;

  const isWeekend = day === 0 || day === 6;
  const isFriday = day === 5;

  if (isWeekend) score += 10;

  // Morning office/school rush
  if (hour >= 7 && hour <= 10) score += 12;

  // Lunch and shopping movement
  if (hour >= 12 && hour <= 14) score += 6;

  // Evening peak
  if (hour >= 17 && hour <= 21) score += 16;

  // Night-life/leisure crowd
  if (hour >= 21 && hour <= 23) score += isWeekend || isFriday ? 10 : 4;

  // Very early hours are typically quiet
  if (hour >= 0 && hour <= 5) score -= 8;

  return Math.max(-10, Math.min(30, score));
}

function classify(score) {
  if (score <= 30) return "Low";
  if (score <= 60) return "Medium";
  return "High";
}

module.exports = { getTimeWeight, classify };
