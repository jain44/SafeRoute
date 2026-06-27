// SafeRoute Frontend Config
// All API calls go to this base URL (same server serves frontend + backend)
window.SR_CONFIG = {
  API_BASE: '', // Empty = same origin (backend serves frontend)
  FIREBASE_DB_URL: 'https://saferoute-onjourney-default-rtdb.asia-southeast1.firebasedatabase.app',
  OSRM_BASE: 'https://router.project-osrm.org',
};

// Helper: call our backend API
async function srFetch(path, options = {}) {
  const url = `${window.SR_CONFIG.API_BASE}${path}`;
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

// Helper: write location to Firebase REST (no SDK needed)
async function writeLocationToFirebase(journeyId, lat, lng, accuracy) {
  const ts = Date.now();
  const url = `${window.SR_CONFIG.FIREBASE_DB_URL}/journeys/${journeyId}/locations/${ts}.json`;
  await fetch(url, {
    method: 'PUT',
    body: JSON.stringify({ lat, lng, accuracy }),
  });
}

// Helper: get latest location from Firebase REST
async function getLatestLocation(journeyId) {
  const url = `${window.SR_CONFIG.FIREBASE_DB_URL}/journeys/${journeyId}/locations.json?orderBy="$key"&limitToLast=1`;
  const res = await fetch(url);
  const data = await res.json();
  if (!data) return null;
  const entries = Object.entries(data);
  if (!entries.length) return null;
  const [ts, loc] = entries[0];
  return { timestamp: parseInt(ts), ...loc };
}

// Helper: get journey status from Firebase REST
async function getJourneyStatus(journeyId) {
  const url = `${window.SR_CONFIG.FIREBASE_DB_URL}/journeys/${journeyId}/status.json`;
  const res = await fetch(url);
  return res.json();
}

// Storage helpers
const Storage = {
  get: (key) => { try { return JSON.parse(localStorage.getItem(`sr_${key}`)); } catch { return null; } },
  set: (key, val) => localStorage.setItem(`sr_${key}`, JSON.stringify(val)),
  remove: (key) => localStorage.removeItem(`sr_${key}`),
};

// Toast notification
let toastTimeout;
function showToast(msg, duration = 3000) {
  let toast = document.getElementById('toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'toast';
    toast.className = 'toast';
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  clearTimeout(toastTimeout);
  toast.classList.add('show');
  toastTimeout = setTimeout(() => toast.classList.remove('show'), duration);
}

// Format duration in minutes
function formatDuration(seconds) {
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins} min`;
  return `${Math.floor(mins/60)}h ${mins%60}m`;
}

// Format distance in km
function formatDistance(meters) {
  if (meters < 1000) return `${Math.round(meters)}m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

// Format time as HH:MM AM/PM
function formatTime(ts) {
  return new Date(ts).toLocaleTimeString('en-IN', {
    hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata'
  });
}

// Get score color label
function scoreLabel(score) {
  if (score >= 70) return 'green';
  if (score >= 40) return 'yellow';
  return 'red';
}

// Score display text
function scoreText(label) {
  const map = { green: 'Safe', yellow: 'Caution', red: 'High Risk' };
  return map[label] || label;
}
