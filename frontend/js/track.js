// Public tracking page logic — no auth required

const params = new URLSearchParams(window.location.search);
const shareToken = params.get('token');

if (!shareToken) {
  document.getElementById('track-content').innerHTML = `
    <div class="error-card">
      <div style="font-size:32px;margin-bottom:8px">🔗</div>
      <div style="font-weight:700;margin-bottom:6px">Invalid tracking link</div>
      <div style="font-size:14px">This link may have expired or is incorrect.</div>
    </div>
  `;
}

// Initialize Leaflet map
const map = L.map('map', { zoomControl: false, attributionControl: false });
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
L.control.zoom({ position: 'bottomright' }).addTo(map);

let userMarker = null;
let destMarker = null;
let journeyData = null;
let lastStatus = null;

function createUserIcon(isSos = false) {
  const color = isSos ? '#991B1B' : '#1E1B4B';
  return L.divIcon({
    html: `<div style="position:relative;width:22px;height:22px">
      <div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:44px;height:44px;border-radius:50%;background:${isSos ? 'rgba(153,27,27,0.18)' : 'rgba(30,27,75,0.18)'};animation:ripple 2s infinite"></div>
      <div style="width:22px;height:22px;background:${color};border:3px solid white;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,0.4);position:relative;z-index:2"></div>
    </div>
    <style>@keyframes ripple{0%{transform:translate(-50%,-50%) scale(0.6);opacity:1}100%{transform:translate(-50%,-50%) scale(2.5);opacity:0}}</style>`,
    iconSize: [22, 22], iconAnchor: [11, 11], className: '',
  });
}

async function loadJourney() {
  if (!shareToken) return;

  try {
    const data = await srFetch(`/api/track/${shareToken}`);
    journeyData = data;
    renderJourney(data);
  } catch (err) {
    if (err.message.includes('not found') || err.message.includes('expired')) {
      document.getElementById('track-content').innerHTML = `
        <div class="error-card">
          <div style="font-size:32px;margin-bottom:8px">🔒</div>
          <div style="font-weight:700;margin-bottom:6px">Link expired</div>
          <div style="font-size:14px">This journey has ended. The tracking link is no longer active.</div>
        </div>
      `;
    } else {
      document.getElementById('track-content').innerHTML = `
        <div class="error-card">
          <div style="font-weight:700;margin-bottom:6px">Connection error</div>
          <div style="font-size:14px">${err.message}</div>
        </div>
      `;
    }
  }
}

function renderJourney(data) {
  const { userName, status, origin, destination, startTime, expectedReturn, checkedInAt, sosLog, latestLocation, cabDetails } = data;
  const isSos = status === 'sos_triggered' || sosLog?.triggered;
  const isCompleted = status === 'completed';

  // Update header
  document.getElementById('track-user-name').textContent = `${userName}'s live location`;

  // Update last updated time
  const updatedText = latestLocation
    ? `Last updated: ${new Date(latestLocation.timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}`
    : 'Waiting for location...';
  document.getElementById('track-updated').textContent = updatedText;

  // Update header color for SOS
  if (isSos) {
    document.getElementById('track-header').style.background = '#991B1B';
  } else if (isCompleted) {
    document.getElementById('track-header').style.background = '#166534';
  }

  // Map: update user location
  if (latestLocation) {
    const { lat, lng } = latestLocation;
    if (!userMarker) {
      userMarker = L.marker([lat, lng], { icon: createUserIcon(isSos) }).addTo(map);
      map.setView([lat, lng], 15);
    } else {
      userMarker.setLatLng([lat, lng]);
    }
  } else if (origin) {
    map.setView([origin.lat, origin.lng], 14);
  }

  // Destination marker
  if (destination && !destMarker) {
    destMarker = L.marker([destination.lat, destination.lng], {
      icon: L.divIcon({
        html: `<div style="background:#166534;color:white;width:32px;height:32px;border-radius:50%;border:3px solid white;display:flex;align-items:center;justify-content:center;font-size:14px;box-shadow:0 2px 8px rgba(0,0,0,0.3)">📍</div>`,
        iconSize: [32, 32], iconAnchor: [16, 16], className: '',
      })
    }).bindPopup(`<b>Destination</b><br>${destination.name}`).addTo(map);
  }

  // Fit bounds
  if (latestLocation && destination) {
    map.fitBounds([[latestLocation.lat, latestLocation.lng], [destination.lat, destination.lng]], { padding: [50, 50] });
  }

  // Build info content
  let content = '';

  // SOS Alert
  if (isSos) {
    content += `
      <div class="sos-alert-card">
        <div class="sos-alert-icon">🚨</div>
        <div class="sos-alert-title">SOS TRIGGERED</div>
        <div class="sos-alert-sub">
          ${userName} may need help. Emergency contacts and police have been alerted.
          ${sosLog?.firedAt ? `<br>Triggered at ${formatTime(sosLog.firedAt)}` : ''}
        </div>
      </div>
    `;
  }

  // Arrived
  if (isCompleted) {
    content += `
      <div class="arrived-card">
        <div class="arrived-icon">✅</div>
        <div class="arrived-title">${userName} arrived safely</div>
        <div class="arrived-sub">
          at ${destination?.name || 'destination'}
          ${checkedInAt ? ` · ${formatTime(checkedInAt)}` : ''}
        </div>
      </div>
    `;
  }

  // Journey info card
  content += `
    <div class="track-info-card">
      <div class="track-row">
        <span class="track-icon">🟢</span>
        <div>
          <div class="track-label">STARTED FROM</div>
          <div class="track-value">${origin?.name || '—'}</div>
        </div>
      </div>
      <div class="track-row">
        <span class="track-icon">📍</span>
        <div>
          <div class="track-label">DESTINATION</div>
          <div class="track-value">${destination?.name || '—'}</div>
        </div>
      </div>
      <div class="track-row">
        <span class="track-icon">🕐</span>
        <div>
          <div class="track-label">STARTED AT</div>
          <div class="track-value">${startTime ? formatTime(startTime) : '—'}</div>
        </div>
      </div>
      <div class="track-row">
        <span class="track-icon">⏰</span>
        <div>
          <div class="track-label">EXPECTED RETURN</div>
          <div class="track-value">${expectedReturn ? formatTime(expectedReturn) : '—'}</div>
        </div>
      </div>
      ${cabDetails ? `
      <div class="track-row">
        <span class="track-icon">🚖</span>
        <div>
          <div class="track-label">CAB DETAILS</div>
          <div class="track-value">${cabDetails.driverName} · ${cabDetails.vehicleNumber}</div>
        </div>
      </div>` : ''}
      <div>
        <div class="${isSos ? 'score-badge red' : isCompleted ? 'score-badge green' : 'score-badge green'} status-badge">
          ${isSos ? '🚨 SOS TRIGGERED' : isCompleted ? '✅ Arrived Safely' : '🟢 Journey Active'}
        </div>
      </div>
    </div>
  `;

  if (!isCompleted && !isSos) {
    content += `<div class="refresh-note">📡 Auto-refreshes every 10 seconds</div>`;
  }

  document.getElementById('track-content').innerHTML = content;
}

// Auto-refresh every 10 seconds
loadJourney();
if (shareToken) {
  setInterval(loadJourney, 10000);
}
