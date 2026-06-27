// Home screen logic

// Auth guard
const user = Storage.get('user');
if (!user) window.location.href = '/onboarding.html';

// Greeting
const hour = new Date().getHours();
const greeting = hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : hour < 21 ? 'Evening' : 'Night';
document.getElementById('time-greeting').textContent = greeting;
document.getElementById('user-name-display').textContent = user.name ? user.name.split(' ')[0] : 'there';

// Area safety strip (based on current time)
const areaScore = hour >= 6 && hour < 19 ? 'green' : hour < 21 ? 'yellow' : 'red';
const areaTexts = {
  green: `Your area is safe right now (${hour}:00)`,
  yellow: `Stay alert — evening caution advised`,
  red: `High-risk hours — use SafeRoute for all journeys`,
};
const strip = document.getElementById('area-strip');
strip.className = `safety-strip ${areaScore}`;
document.getElementById('area-text').textContent = areaTexts[areaScore];

// ---- State ----
let selectedOrigin = null;
let selectedDest = null;
let activeField = null; // 'origin' | 'dest'

const originInput = document.getElementById('origin-input');
const destInput = document.getElementById('dest-input');
const autoList = document.getElementById('autocomplete-list');
const findBtn = document.getElementById('btn-find-routes');

// ---- Check if both fields are filled → enable Find Routes button ----
function checkReady() {
  if (selectedOrigin && selectedDest) {
    findBtn.disabled = false;
    findBtn.textContent = '🔍 Find Safe Routes';
  } else {
    findBtn.disabled = true;
    findBtn.textContent = '🔍 Find Safe Routes';
  }
}

// ---- Autocomplete ----
let autocompleteTimeout;

function attachAutocomplete(input, fieldType) {
  input.addEventListener('focus', () => { activeField = fieldType; });
  input.addEventListener('input', () => {
    const q = input.value.trim();
    // Clear selection when user edits
    if (fieldType === 'origin') selectedOrigin = null;
    else selectedDest = null;
    checkReady();

    clearTimeout(autocompleteTimeout);
    if (q.length < 2) { autoList.classList.add('hidden'); return; }
    autocompleteTimeout = setTimeout(() => fetchSuggestions(q), 380);
  });
}

attachAutocomplete(originInput, 'origin');
attachAutocomplete(destInput, 'dest');

async function fetchSuggestions(q) {
  try {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q + ', India')}&format=json&limit=6&accept-language=en`;
    const res = await fetch(url);
    const results = await res.json();

    autoList.innerHTML = '';
    if (!results.length) { autoList.classList.add('hidden'); return; }

    results.forEach(r => {
      const item = document.createElement('div');
      item.className = 'autocomplete-item';
      const name = r.display_name.split(',')[0];
      const addr = r.display_name.split(',').slice(1, 3).join(',').trim();
      item.innerHTML = `
        <div class="autocomplete-icon">📍</div>
        <div>
          <div class="autocomplete-name">${name}</div>
          <div class="autocomplete-addr">${addr}</div>
        </div>
      `;
      item.addEventListener('click', () => {
        const place = { name: r.display_name.split(',')[0], lat: parseFloat(r.lat), lng: parseFloat(r.lon) };
        selectPlace(place);
      });
      autoList.appendChild(item);
    });

    autoList.classList.remove('hidden');
  } catch (e) {
    console.error('Autocomplete error:', e);
  }
}

function selectPlace(place) {
  autoList.classList.add('hidden');
  if (activeField === 'origin') {
    selectedOrigin = place;
    originInput.value = place.name;
    originInput.classList.add('has-value');
    destInput.focus(); // jump to next field
    activeField = 'dest';
  } else {
    selectedDest = place;
    destInput.value = place.name;
    destInput.classList.add('has-value');
  }
  checkReady();
}

// Hide autocomplete on outside click
document.addEventListener('click', (e) => {
  if (!e.target.closest('.search-card-wrap')) autoList.classList.add('hidden');
});

// ---- GPS button ----
document.getElementById('btn-use-gps').addEventListener('click', () => {
  if (!navigator.geolocation) { showToast('GPS not available in this browser'); return; }
  const btn = document.getElementById('btn-use-gps');
  btn.textContent = '⏳...';
  btn.disabled = true;
  navigator.geolocation.getCurrentPosition(
    pos => {
      selectedOrigin = { lat: pos.coords.latitude, lng: pos.coords.longitude, name: 'Current Location' };
      originInput.value = 'Current Location';
      originInput.classList.add('has-value');
      btn.textContent = '📡 GPS';
      btn.disabled = false;
      checkReady();
      showToast('Using your current location');
    },
    () => {
      btn.textContent = '📡 GPS';
      btn.disabled = false;
      showToast('Could not get GPS — pick from chips below');
    },
    { timeout: 8000, enableHighAccuracy: true }
  );
});

// ---- Quick destination chips ----
document.querySelectorAll('.dest-chip').forEach(chip => {
  chip.addEventListener('click', () => {
    selectedDest = { name: chip.dataset.name, lat: parseFloat(chip.dataset.lat), lng: parseFloat(chip.dataset.lng) };
    destInput.value = chip.dataset.name;
    destInput.classList.add('has-value');
    checkReady();
    if (!selectedOrigin) { originInput.focus(); showToast('Now pick your starting point'); }
  });
});

// ---- Quick origin chips ----
document.querySelectorAll('.origin-chip').forEach(chip => {
  chip.addEventListener('click', () => {
    selectedOrigin = { name: chip.dataset.name, lat: parseFloat(chip.dataset.lat), lng: parseFloat(chip.dataset.lng) };
    originInput.value = chip.dataset.name;
    originInput.classList.add('has-value');
    checkReady();
    if (!selectedDest) { destInput.focus(); showToast('Now pick your destination'); }
  });
});

// ---- Find Routes button ----
findBtn.addEventListener('click', () => {
  if (!selectedOrigin || !selectedDest) { showToast('Please set both From and To locations'); return; }
  Storage.set('pending_origin', selectedOrigin);
  Storage.set('pending_destination', selectedDest);
  window.location.href = '/route-select.html';
});

// ---- Cab mode ----
document.getElementById('btn-cab-mode').addEventListener('click', () => {
  document.getElementById('cab-overlay').classList.add('show');
});

document.getElementById('btn-cab-cancel').addEventListener('click', () => {
  document.getElementById('cab-overlay').classList.remove('show');
});

document.getElementById('btn-cab-confirm').addEventListener('click', () => {
  const origin = { lat: 13.0012, lng: 80.2565, name: 'Adyar, Chennai' };
  const dest   = { lat: 13.0113, lng: 80.2339, name: 'Anna University, Guindy' };
  Storage.set('pending_origin', origin);
  Storage.set('pending_destination', dest);
  Storage.set('cab_mode', { driverName: 'Rajan Kumar', vehicleNumber: 'TN09 AB 1234', bookingId: 'OJ-8821' });
  document.getElementById('cab-overlay').classList.remove('show');
  window.location.href = '/route-select.html';
});

// ---- Settings ----
document.getElementById('btn-settings').addEventListener('click', () => {
  window.location.href = '/onboarding.html';
});
