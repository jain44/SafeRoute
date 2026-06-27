const twilio = require('twilio');

let client;

function getClient() {
  if (!client) {
    client = twilio(
      process.env.TWILIO_ACCOUNT_SID,
      process.env.TWILIO_AUTH_TOKEN
    );
  }
  return client;
}

const FROM = () => process.env.TWILIO_PHONE_NUMBER;

/**
 * Normalise phone number — adds +91 for bare 10-digit Indian numbers.
 * Leaves numbers that already have a country code untouched.
 */
function formatPhone(raw = '') {
  const digits = raw.replace(/\D/g, '');      // strip spaces, dashes, brackets etc.
  if (digits.length === 10) return `+91${digits}`;          // bare Indian mobile
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `+91${digits.slice(1)}`; // 0XXXXXXXXXX
  if (digits.length > 10) return `+${digits}`; // already has country code digits
  return `+${digits}`;
}

/**
 * Send live location share SMS to trusted contacts
 */
async function sendLocationShare({ contactPhone, userName, destination, trackUrl, eta }) {
  const etaStr = eta ? new Date(eta).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }) : 'unknown';
  const body =
    `${userName} started a journey to ${destination}.\n` +
    `Track her live: ${trackUrl}\n` +
    `ETA: ${etaStr} — SafeRoute by OneJourney`;

  return getClient().messages.create({ body, from: FROM(), to: formatPhone(contactPhone) });
}

/**
 * Send SOS alert to trusted contacts
 */
async function sendSOSToContact({ contactPhone, userName, lat, lng, startTime, expectedReturn }) {
  const started = new Date(startTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  const expected = new Date(expectedReturn).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  const mapsLink = `https://maps.google.com/?q=${lat},${lng}`;
  const body =
    `ALERT: ${userName} may need help. Last known location:\n` +
    `${mapsLink}\n` +
    `Journey started: ${started} | Expected return: ${expected}\n` +
    `Call her immediately. — SafeRoute SOS`;

  return getClient().messages.create({ body, from: FROM(), to: formatPhone(contactPhone) });
}

/**
 * Send SOS alert to police node
 */
async function sendSOSToPolice({ policePhone, userName, userPhone, lat, lng, expectedReturn }) {
  const expected = new Date(expectedReturn).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  const mapsLink = `https://maps.google.com/?q=${lat},${lng}`;
  const body =
    `SafeRoute Emergency — User: ${userName} (${userPhone})\n` +
    `Last location: ${lat.toFixed(4)}, ${lng.toFixed(4)} (${mapsLink})\n` +
    `Did not check in by ${expected}. Automated alert.`;

  return getClient().messages.create({ body, from: FROM(), to: formatPhone(policePhone) });
}

/**
 * Send safe arrival SMS to contacts
 */
async function sendArrival({ contactPhone, userName, destination, arrivedAt }) {
  const timeStr = new Date(arrivedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  const body =
    `${userName} arrived safely at ${destination} at ${timeStr}.\n` +
    `Journey complete. — SafeRoute by OneJourney`;

  return getClient().messages.create({ body, from: FROM(), to: formatPhone(contactPhone) });
}

module.exports = { sendLocationShare, sendSOSToContact, sendSOSToPolice, sendArrival };
