// Route Selection — distinct routes with clear score comparison and proper error handling

const user = Storage.get('user');
if (!user) window.location.href = '/onboarding.html';

const origin = Storage.get('pending_origin');
const dest   = Storage.get('pending_destination');
const cabMode = Storage.get('cab_mode');

if (!origin || !dest) { window.location.href = '/home.html'; }

// Update header
document.getElementById('dest-header').textContent = dest.name.split(',')[0];
document.getElementById('dest-sub').textContent = `From: ${origin.name}`;

// Show cab banner
if (cabMode) {
  document.getElementById('cab-banner').classList.remove('hidden');
  document.getElementById('cab-details-text').textContent =
    `${cabMode.driverName} · ${cabMode.vehicleNumber} · ${cabMode.bookingId}`;
}

// ---- Map setup ----
const map = L.map('map', { zoomControl: true, attributionControl: false });
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);

function pinIcon(color, emoji) {
  return L.divIcon({
    html: `<div style="background:${color};color:white;width:34px;height:34px;border-radius:50%;border:3px solid white;display:flex;align-items:center;justify-content:center;font-size:15px;box-shadow:0 2px 10px rgba(0,0,0,0.35)">${emoji}</div>`,
    iconSize: [34,34], iconAnchor: [17,17], className:'',
  });
}

L.marker([origin.lat, origin.lng], { icon: pinIcon('#1E1B4B','🏠') })
  .bindPopup(`<b>Start</b><br>${origin.name}`).addTo(map);
L.marker([dest.lat, dest.lng], { icon: pinIcon('#166534','📍') })
  .bindPopup(`<b>Destination</b><br>${dest.name}`).addTo(map);

map.fitBounds([[origin.lat, origin.lng],[dest.lat, dest.lng]], { padding:[50,50] });

// ---- Route state ----
const SAFE_COLORS   = { green:'#166534', yellow:'#b45309', red:'#991B1B' };
const ROUTE_STROKE  = { green:'#22c55e', yellow:'#eab308', red:'#ef4444' };

let routePolylines = [];   // L.polyline per route
let selectedIdx = 0;
let routesData  = [];

// ---- 3 Distinct OSRM waypoints ----
// We inject different mid-waypoints to force genuinely different paths
function getMidpoints() {
  const midLat = (origin.lat + dest.lat) / 2;
  const midLng = (origin.lng + dest.lng) / 2;
  return [
    null,                                           // Route 0: direct
    { lat: midLat + 0.012, lng: midLng + 0.010 }, // Route 1: shifted north-east
    { lat: midLat - 0.010, lng: midLng - 0.012 }, // Route 2: shifted south-west
  ];
}

async function fetchOSRMRoute(mid) {
  let coords = `${origin.lng},${origin.lat};${dest.lng},${dest.lat}`;
  if (mid) coords = `${origin.lng},${origin.lat};${mid.lng},${mid.lat};${dest.lng},${dest.lat}`;
  const url = `${window.SR_CONFIG.OSRM_BASE}/route/v1/driving/${coords}?overview=full&geometries=geojson`;
  const res  = await fetch(url);
  const data = await res.json();
  if (data.code !== 'Ok' || !data.routes?.length) return null;
  return data.routes[0];
}

// ---- Load routes ----
async function loadRoutes() {
  try {
    const hour = new Date().getHours();
    const mids = getMidpoints();

    // Fetch OSRM and safety scores in parallel
    const [osrmResults, scoresRes] = await Promise.all([
      Promise.all(mids.map(m => fetchOSRMRoute(m).catch(() => null))),
      srFetch(`/api/safety/routes?originLat=${origin.lat}&originLng=${origin.lng}&destLat=${dest.lat}&destLng=${dest.lng}&time=${hour}`)
    ]);

    const scores = scoresRes.routes;

    routesData = scores.map((s, i) => ({
      ...s,
      geometry: osrmResults[i]?.geometry || osrmResults[0]?.geometry,
      duration: osrmResults[i]?.duration || osrmResults[0]?.duration,
      distance: osrmResults[i]?.distance || osrmResults[0]?.distance,
    }));

    // Draw all 3 polylines (dim non-selected)
    routePolylines.forEach(p => p.remove());
    routePolylines = [];

    routesData.forEach((route, i) => {
      if (!route.geometry) return;
      const coords = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
      const color  = ROUTE_STROKE[route.safetyLabel] || '#6B7280';
      const poly   = L.polyline(coords, {
        color,
        weight: 5,
        opacity: 0.35,
        dashArray: i === 1 ? '10,6' : i === 2 ? '4,8' : null,
      }).addTo(map);
      routePolylines.push(poly);
    });

    document.getElementById('loading').classList.add('hidden');
    renderCards(routesData);
    selectRoute(0);

  } catch (err) {
    console.error('Route load error:', err);
    document.getElementById('loading').innerHTML = `
      <div style="color:var(--danger-text);text-align:center">
        ⚠️ ${err.message || 'Failed to load routes.'}<br>
        <button onclick="loadRoutes()" class="btn btn-secondary btn-sm" style="margin-top:10px">Retry</button>
      </div>`;
  }
}

function renderCards(routes) {
  const container = document.getElementById('route-cards');
  container.innerHTML = '';

  routes.forEach((route, i) => {
    const sl   = route.safetyLabel || 'green';
    const name = route.routeName   || `Route ${i+1}`;
    const card = document.createElement('div');
    card.className = 'route-card';
    card.id = `rc-${i}`;

    card.innerHTML = `
      <div class="route-card-header">
        <div>
          <div class="route-label">${name}</div>
          <div class="route-meta" style="margin-top:4px">
            ${route.duration ? `<span>⏱ ${formatDuration(route.duration)}</span>` : ''}
            ${route.distance ? `<span>📏 ${formatDistance(route.distance)}</span>` : ''}
          </div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
          <span class="score-number-large ${sl}">${route.score}</span>
          <span class="score-badge ${sl}">${scoreText(sl)}</span>
        </div>
      </div>
      ${route.riskNote ? `<div class="route-risk ${sl}">⚠️ ${route.riskNote}</div>` : ''}
      <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">
        <span style="font-size:11px;color:var(--text-secondary)">🕐 Time weight: ${route.factors?.timeScore ?? '—'}</span>
        <span style="font-size:11px;color:var(--text-secondary)">🚨 Incident: ${route.factors?.incidentScore ?? '—'}</span>
        <span style="font-size:11px;color:var(--text-secondary)">💡 Lighting: ${route.factors?.lightingScore ?? '—'}</span>
      </div>
    `;

    card.addEventListener('click', () => selectRoute(i));
    container.appendChild(card);
  });

  document.getElementById('return-time-row').classList.remove('hidden');
  document.getElementById('btn-start').classList.remove('hidden');
  setDefaultReturnTime();
}

function selectRoute(i) {
  selectedIdx = i;

  // Card UI — highlight selected
  routesData.forEach((_, idx) => {
    const card = document.getElementById(`rc-${idx}`);
    if (!card) return;
    card.classList.toggle('active', idx === i);
  });

  // Polyline UI — bold selected, dim others
  routePolylines.forEach((poly, idx) => {
    const route = routesData[idx];
    const color = ROUTE_STROKE[route?.safetyLabel] || '#6B7280';
    if (idx === i) {
      poly.setStyle({ weight: 6, opacity: 0.95, color });
      poly.bringToFront();
    } else {
      poly.setStyle({ weight: 4, opacity: 0.28, color });
    }
  });

  // Fly map to selected route
  if (routePolylines[i]) {
    map.fitBounds(routePolylines[i].getBounds(), { padding: [40,40], animate: true });
  }
}

function setDefaultReturnTime() {
  const dur  = routesData[0]?.duration || 3600;
  const eta  = Date.now() + dur * 1000 + 15 * 60 * 1000;
  const d    = new Date(eta);
  const hh   = String(d.getHours()).padStart(2,'0');
  const mm   = String(d.getMinutes()).padStart(2,'0');
  document.getElementById('return-time-input').value = `${hh}:${mm}`;
}

// ---- Start Journey ----
document.getElementById('btn-start').addEventListener('click', async () => {
  const btn = document.getElementById('btn-start');
  btn.disabled = true;
  btn.innerHTML = '<div class="spinner" style="width:18px;height:18px;border-width:2px;margin-right:8px"></div> Starting...';

  try {
    const timeInput = document.getElementById('return-time-input').value;
    let expectedReturn;
    if (timeInput) {
      const [hh, mm] = timeInput.split(':').map(Number);
      const d = new Date();
      d.setHours(hh, mm, 0, 0);
      if (d.getTime() < Date.now()) d.setDate(d.getDate() + 1);
      expectedReturn = d.getTime();
    } else {
      expectedReturn = Date.now() + 60 * 60 * 1000;
    }

    const payload = {
      userId:         user.id,
      userName:       user.name,
      userPhone:      user.phone,
      origin,
      destination:    dest,
      expectedReturn,
      contacts:       user.contacts || [],
      cabDetails:     cabMode || null,
    };

    console.log('Starting journey with payload:', payload);

    const res = await srFetch('/api/journey/start', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    console.log('Journey started:', res);

    Storage.set('active_journey', {
      journeyId:      res.journeyId,
      shareToken:     res.shareToken,
      trackUrl:       res.trackUrl,
      origin,
      destination:    dest,
      expectedReturn,
      startTime:      res.startTime,
    });
    Storage.remove('cab_mode');

    const contactMsg = res.smsSent > 0
      ? `📱 SMS sent to ${res.smsSent} contact${res.smsSent > 1 ? 's' : ''}`
      : '⚠️ No SMS (add verified contacts in Twilio)';
    showToast(`🛡️ Journey started! ${contactMsg}`);

    setTimeout(() => { window.location.href = '/journey-active.html'; }, 1000);

  } catch (err) {
    console.error('Journey start failed:', err);
    btn.disabled = false;
    btn.innerHTML = '🛡️ Start Journey';

    // Show clear error to user
    let msg = err.message || 'Unknown error';
    if (msg.includes('fetch')) msg = 'Cannot reach server — is it running?';
    showToast(`❌ Start failed: ${msg}`, 5000);

    // Show inline error
    const errDiv = document.getElementById('start-error') || (() => {
      const d = document.createElement('div');
      d.id = 'start-error';
      d.style.cssText = 'background:var(--danger-bg);color:var(--danger-text);border-radius:10px;padding:10px 14px;font-size:13px;margin-top:8px;border:1px solid var(--danger-border)';
      btn.insertAdjacentElement('afterend', d);
      return d;
    })();
    errDiv.textContent = `❌ ${msg}`;
  }
});

loadRoutes();
