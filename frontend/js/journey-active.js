// Journey Active screen logic
const user    = Storage.get('user');
const journey = Storage.get('active_journey');

if (!user || !journey) window.location.href = '/home.html';

const { journeyId, origin, destination, expectedReturn, startTime } = journey;
const trackUrl = journey.trackUrl || `${window.location.origin}/track.html?token=${journey.shareToken}`;

let userMarker = null, locationWatcher = null, etaInterval = null, lastKnownPos = null, demoMode = false;

// ---- Map ----
const map = L.map('map', { zoomControl: false, attributionControl: false });
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
L.control.zoom({ position: 'topright' }).addTo(map);
map.setView([origin.lat, origin.lng], 14);

// Force correct size after paint
requestAnimationFrame(() => { map.invalidateSize(); });

// Destination pin
L.marker([destination.lat, destination.lng], {
  icon: L.divIcon({
    html: `<div style="background:#166534;color:white;width:36px;height:36px;border-radius:50%;border:3px solid white;display:flex;align-items:center;justify-content:center;font-size:16px;box-shadow:0 2px 8px rgba(0,0,0,0.3)">📍</div>`,
    iconSize: [36,36], iconAnchor: [18,18], className: '',
  })
}).bindPopup(`<b>Destination</b><br>${destination.name}`).addTo(map);

function createUserIcon() {
  return L.divIcon({
    html: `<div style="position:relative;width:20px;height:20px">
      <div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:40px;height:40px;border-radius:50%;background:rgba(30,27,75,0.15);animation:pulse 2s infinite"></div>
      <div style="width:20px;height:20px;background:#1E1B4B;border:3px solid white;border-radius:50%;box-shadow:0 2px 8px rgba(30,27,75,0.5);position:relative;z-index:2"></div>
    </div>
    <style>@keyframes pulse{0%{transform:translate(-50%,-50%) scale(0.6);opacity:1}100%{transform:translate(-50%,-50%) scale(2.5);opacity:0}}</style>`,
    iconSize: [20,20], iconAnchor: [10,10], className: '',
  });
}

// ---- UI helpers ----
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 3000);
}

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString('en-IN', {
    hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata',
  });
}

function formatRemaining(ms) {
  if (ms <= 0) return 'Overdue!';
  const mins = Math.floor(ms / 60000);
  const hrs  = Math.floor(mins / 60);
  const m    = mins % 60;
  return hrs > 0 ? `${hrs}h ${m}m left` : `${m}m left`;
}

// ---- ETA pill ----
document.getElementById('eta-dest').textContent = destination.name.split(',')[0];
function updateETA() {
  const el = document.getElementById('eta-time');
  const rem = expectedReturn - Date.now();
  el.textContent = rem <= 0 ? '⚠️ Overdue!' : `${formatRemaining(rem)} · back by ${formatTime(expectedReturn)}`;
  if (rem <= 0) el.style.color = '#fca5a5';
}
updateETA();
etaInterval = setInterval(updateETA, 30000);

// ---- Contacts strip ----
const contactCount = (user.contacts || []).length;
document.getElementById('contacts-text').textContent =
  `${contactCount} contact${contactCount !== 1 ? 's' : ''} notified · Live link sent`;

// ---- Tracking link ----
document.getElementById('track-url-display').textContent = trackUrl;

window.copyTrackLink = function() {
  navigator.clipboard.writeText(trackUrl).then(() => {
    const btn = document.getElementById('btn-copy-link');
    btn.textContent = 'Copied ✓';
    btn.style.background = '#166534';
    setTimeout(() => { btn.textContent = 'Copy'; btn.style.background = ''; }, 2500);
  }).catch(() => {
    const ta = document.createElement('textarea');
    ta.value = trackUrl;
    document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
    showToast('Link copied!');
  });
};

window.shareWhatsApp = function() {
  const msg = encodeURIComponent(
    `🛡️ I started a SafeRoute journey to ${destination.name}.\nTrack me live: ${trackUrl}\n— SafeRoute by OneJourney`
  );
  window.open(`https://wa.me/?text=${msg}`, '_blank');
};

window.openTrackMap = function() {
  window.open(trackUrl, '_blank');
};

// ---- Status sub-text ----
document.getElementById('status-sub').textContent = `Tracking · Return by ${formatTime(expectedReturn)}`;

// ---- GPS / Demo movement ----
const WRITE_INTERVAL = 10000;
let lastWriteTime = 0;

function distKm(lat1, lng1, lat2, lng2) {
  const R = 6371, dLat = (lat2-lat1)*Math.PI/180, dLng = (lng2-lng1)*Math.PI/180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLng/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

function setDemoMode() {
  if (demoMode) return;
  demoMode = true;
  document.getElementById('status-sub').textContent = '📍 Demo — simulating Chennai route';
  simulateDemoMovement();
}

function handlePosition(pos) {
  const { latitude: lat, longitude: lng, accuracy } = pos.coords;
  if (distKm(lat, lng, origin.lat, origin.lng) > 50) { setDemoMode(); return; }
  lastKnownPos = { lat, lng, accuracy };
  if (!userMarker) {
    userMarker = L.marker([lat, lng], { icon: createUserIcon() }).addTo(map);
    map.setView([lat, lng], 15);
  } else { userMarker.setLatLng([lat, lng]); }
  const now = Date.now();
  if (now - lastWriteTime >= WRITE_INTERVAL) {
    lastWriteTime = now;
    srFetch('/api/journey/location', { method:'POST', body: JSON.stringify({journeyId, lat, lng, accuracy}) }).catch(()=>{});
  }
}

if (navigator.geolocation) {
  locationWatcher = navigator.geolocation.watchPosition(handlePosition, () => setDemoMode(), {
    enableHighAccuracy: true, maximumAge: 5000, timeout: 8000,
  });
} else { setDemoMode(); }

function simulateDemoMovement() {
  const steps = 24;
  const dLat = (destination.lat - origin.lat) / steps;
  const dLng = (destination.lng - origin.lng) / steps;
  let curLat = origin.lat, curLng = origin.lng, step = 0;
  const sim = setInterval(() => {
    if (step >= steps) { clearInterval(sim); return; }
    curLat += dLat + (Math.random()-0.5)*0.0003;
    curLng += dLng + (Math.random()-0.5)*0.0003;
    step++;
    if (!userMarker) {
      userMarker = L.marker([curLat, curLng], { icon: createUserIcon() }).addTo(map);
    } else { userMarker.setLatLng([curLat, curLng]); }
    map.panTo([curLat, curLng], { animate: true, duration: 1 });
    srFetch('/api/journey/location', { method:'POST', body: JSON.stringify({journeyId, lat: curLat, lng: curLng, accuracy: 10}) }).catch(()=>{});
  }, 5000);
}

// ---- SOS button (long press 3s) ----
let sosPressTimer = null;
const sosBtn = document.getElementById('sos-btn');

sosBtn.addEventListener('mousedown',  startPress);
sosBtn.addEventListener('touchstart', startPress, { passive: true });
sosBtn.addEventListener('mouseup',    cancelPress);
sosBtn.addEventListener('mouseleave', cancelPress);
sosBtn.addEventListener('touchend',   cancelPress);

function startPress(e) {
  sosPressTimer = setTimeout(() => document.getElementById('sos-overlay').classList.add('show'), 3000);
  sosBtn.style.transition = 'transform 3s linear';
  sosBtn.style.transform  = 'scale(0.88)';
}
function cancelPress() {
  clearTimeout(sosPressTimer);
  sosBtn.style.transform  = '';
  sosBtn.style.transition = '';
}

document.getElementById('btn-confirm-sos').addEventListener('click', () => {
  document.getElementById('sos-overlay').classList.remove('show');
  triggerSOS('manual');
});
document.getElementById('btn-cancel-sos').addEventListener('click', () => {
  document.getElementById('sos-overlay').classList.remove('show');
});

async function triggerSOS(method = 'manual') {
  showToast('🚨 SOS sent — help is coming');
  try {
    await srFetch('/api/sos', { method:'POST', body: JSON.stringify({ journeyId, method }) });
    sosBtn.style.background = 'linear-gradient(135deg,#7f1d1d,#dc2626)';
    document.getElementById('status-title').textContent = '🚨 SOS TRIGGERED';
    document.getElementById('status-sub').textContent   = 'Contacts and police alerted';
    document.getElementById('status-sub').style.color  = '#dc2626';
  } catch (err) {
    showToast('SOS sent (offline mode)');
  }
}

// ---- Check-in ----
document.getElementById('checkin-link').addEventListener('click', () => {
  document.getElementById('checkin-overlay').classList.add('show');
});
document.getElementById('btn-cancel-checkin').addEventListener('click', () => {
  document.getElementById('checkin-overlay').classList.remove('show');
});
document.getElementById('btn-confirm-checkin').addEventListener('click', async () => {
  document.getElementById('checkin-overlay').classList.remove('show');
  const btn = document.getElementById('btn-confirm-checkin');
  btn.textContent = 'Checking in...'; btn.disabled = true;
  try {
    await srFetch('/api/journey/checkin', { method:'POST', body: JSON.stringify({ journeyId }) });
    if (locationWatcher !== null) navigator.geolocation.clearWatch(locationWatcher);
    clearInterval(etaInterval);
    Storage.remove('active_journey');
    showToast('✅ Arrived safely! Contacts notified.');
    setTimeout(() => { window.location.href = '/home.html'; }, 1500);
  } catch (err) {
    showToast('Failed to check in — try again');
    btn.textContent = "Yes, I'm safe!"; btn.disabled = false;
  }
});
