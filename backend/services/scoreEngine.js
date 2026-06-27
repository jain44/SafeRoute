/**
 * Safety Score Engine
 * Formula: finalScore = (timeWeight × 0.40) + (incidentScore × 0.35) + (lightingScore × 0.25)
 * All sub-scores normalized to 0–100 before weighting.
 */

// Simple seeded pseudo-random for consistent scores per route
function seededRandom(seed) {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

function hashRoute(originLat, originLng, destLat, destLng) {
  // Simple numeric hash from coordinates
  return Math.round((originLat * 1000 + originLng * 1000 + destLat * 1000 + destLng * 1000) % 9999);
}

/**
 * Time-of-day weight (0–100 scale)
 * 1.0 (6am–7pm) → 0.7 (7–9pm) → 0.4 (9–11pm) → 0.2 (11pm–6am)
 */
function getTimeScore(hour) {
  if (hour >= 6 && hour < 19) return 100;   // Daytime — full score
  if (hour >= 19 && hour < 21) return 70;   // Early evening
  if (hour >= 21 && hour < 23) return 40;   // Late evening
  return 20;                                  // Night / early morning
}

/**
 * Incident score — mocked using seeded random for v1
 * In v2: query NSSO/city data within 500m of route polyline
 */
function getIncidentScore(routeHash) {
  // Seed with route hash — same route always gets same score
  const rand = seededRandom(routeHash + 42);
  // Skew towards safer values for demo realism (60–95 range)
  return Math.round(55 + rand * 40);
}

/**
 * Lighting score — mocked using seeded random for v1
 * In v2: query Overpass API for lit=yes road segments
 */
function getLightingScore(routeHash) {
  const rand = seededRandom(routeHash + 7);
  // 50–90 range
  return Math.round(50 + rand * 40);
}

/**
 * Main score calculator
 * @param {number} originLat
 * @param {number} originLng
 * @param {number} destLat
 * @param {number} destLng
 * @param {number} hour - 0–23
 * @returns {{ score: number, label: string, factors: object }}
 */
function calculateScore(originLat, originLng, destLat, destLng, hour) {
  const routeHash = hashRoute(originLat, originLng, destLat, destLng);

  const timeScore = getTimeScore(hour);
  const incidentScore = getIncidentScore(routeHash);
  const lightingScore = getLightingScore(routeHash);

  const finalScore = Math.round(
    (timeScore * 0.40) +
    (incidentScore * 0.35) +
    (lightingScore * 0.25)
  );

  let label, riskNote;
  if (finalScore >= 70) {
    label = 'green';
    riskNote = null;
  } else if (finalScore >= 40) {
    label = 'yellow';
    riskNote = hour >= 21 ? 'Poorly lit sections after 9 PM' : 'Moderate traffic, limited lighting';
  } else {
    label = 'red';
    riskNote = 'High-risk area — consider alternative route';
  }

  return {
    score: finalScore,
    label,
    riskNote,
    factors: {
      timeScore,
      incidentScore,
      lightingScore,
    },
  };
}

/**
 * Generate 3 route variants with different scores (for route selection screen)
 * Each uses a different seed to produce genuinely different safety scores.
 * routeName = display name, safetyLabel = green/yellow/red color
 */
function calculateRoutesScore(originLat, originLng, destLat, destLng, hour) {

  // Main route — direct path
  const main = calculateScore(originLat, originLng, destLat, destLng, hour);

  // Alternative 1 — via busier main road (different seed offset)
  const alt1 = calculateScore(
    originLat + 0.008,
    originLng + 0.005,
    destLat,
    destLng,
    hour
  );

  // Alternative 2 — quieter back road (different offset)
  const alt2 = calculateScore(
    originLat - 0.006,
    originLng - 0.008,
    destLat,
    destLng,
    hour
  );

  return [
    { routeIndex: 0, routeName: 'Fastest Route', safetyLabel: main.label, ...main },
    { routeIndex: 1, routeName: 'Via Main Road', safetyLabel: alt1.label, ...alt1 },
    { routeIndex: 2, routeName: 'Quieter Route', safetyLabel: alt2.label, ...alt2 },
  ];
}

module.exports = { calculateScore, calculateRoutesScore };
