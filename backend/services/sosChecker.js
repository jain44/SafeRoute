const { getDb } = require('./firebaseAdmin');
const { sendSOSToContact, sendSOSToPolice } = require('./twilioService');
const policeNodes = require('../data/policeNodes.json');

const GRACE_PERIOD_MS = 2 * 60 * 1000; // 2-minute grace period

/**
 * Check all active journeys — fire SOS for any that are overdue
 * This runs every 60 seconds on the server
 */
async function checkOverdueJourneys() {
  try {
    const db = getDb();
    const snapshot = await db.ref('journeys')
      .orderByChild('status')
      .equalTo('active')
      .once('value');

    if (!snapshot.exists()) return;

    const now = Date.now();
    const journeys = snapshot.val();

    for (const [journeyId, journey] of Object.entries(journeys)) {
      const { expectedReturn, sosLog } = journey;
      if (!expectedReturn) continue;
      if (sosLog && sosLog.triggered) continue; // Already fired

      const deadline = expectedReturn + GRACE_PERIOD_MS;
      if (now < deadline) continue; // Not overdue yet

      console.log(`🚨 SOS auto-trigger for journey ${journeyId}`);
      await fireSOS(journeyId, journey, 'auto');
    }
  } catch (err) {
    console.error('SOS checker error:', err.message);
  }
}

/**
 * Fire SOS for a specific journey
 */
async function fireSOS(journeyId, journey, method = 'auto') {
  const db = getDb();

  // Get latest location
  const locSnapshot = await db.ref(`journeys/${journeyId}/locations`).limitToLast(1).once('value');
  let lat = journey.origin?.lat;
  let lng = journey.origin?.lng;

  if (locSnapshot.exists()) {
    const locs = locSnapshot.val();
    const latest = Object.values(locs)[0];
    lat = latest.lat;
    lng = latest.lng;
  }

  // Get user contacts
  const userSnapshot = await db.ref(`users/${journey.userId}`).once('value');
  const user = userSnapshot.val() || {};
  const contacts = user.contacts ? Object.values(user.contacts) : [];
  const sosContacts = contacts.filter(c => c.isSosContact);
  const notifiedPhones = [];

  // SMS to SOS contacts
  for (const contact of sosContacts) {
    try {
      await sendSOSToContact({
        contactPhone: contact.phone,
        userName: user.name || 'User',
        lat,
        lng,
        startTime: journey.startTime,
        expectedReturn: journey.expectedReturn,
      });
      notifiedPhones.push(contact.phone);
      console.log(`✅ SOS SMS sent to contact: ${contact.phone}`);
    } catch (err) {
      console.error(`❌ Failed to SMS contact ${contact.phone}:`, err.message);
    }
  }

  // SMS to police node
  const city = user.city || 'chennai';
  const policeList = policeNodes[city];
  if (policeList && policeList.length > 0) {
    const police = policeList[0]; // Nearest for v1 (hardcoded by city)
    try {
      await sendSOSToPolice({
        policePhone: police.phone,
        userName: user.name || 'User',
        userPhone: user.phone || '',
        lat,
        lng,
        expectedReturn: journey.expectedReturn,
      });
      console.log(`✅ SOS SMS sent to police: ${police.name}`);
    } catch (err) {
      console.error('❌ Failed to SMS police:', err.message);
    }
  }

  // Update Firebase
  await db.ref(`journeys/${journeyId}`).update({
    status: 'sos_triggered',
    'sosLog/triggered': true,
    'sosLog/firedAt': Date.now(),
    'sosLog/method': method,
    'sosLog/contactsNotified': notifiedPhones,
  });

  return { notifiedPhones, lat, lng };
}

/**
 * Start the background checker — runs every 60 seconds
 */
function startSOSChecker() {
  console.log('🛡️  SOS background checker started (60s interval)');
  setInterval(checkOverdueJourneys, 60 * 1000);
  // Also run immediately on start
  setTimeout(checkOverdueJourneys, 5000);
}

module.exports = { startSOSChecker, fireSOS, checkOverdueJourneys };
