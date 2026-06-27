const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { sendLocationShare, sendArrival } = require('../services/twilioService');

// ---- In-memory fallback store (used when Firebase is unavailable) ----
const journeyStore = new Map();   // journeyId → journey object
const tokenIndex   = new Map();   // shareToken → journeyId

// Try Firebase, fall back to memory if it times out
async function tryFirebaseWrite(path, data, timeoutMs = 3000) {
  try {
    const { getDb } = require('../services/firebaseAdmin');
    const db = getDb();
    await Promise.race([
      db.ref(path).set(data),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Firebase timeout')), timeoutMs)),
    ]);
    return true;
  } catch (err) {
    console.warn(`⚠️  Firebase write failed (${err.message}) — using in-memory store`);
    return false;
  }
}

async function tryFirebaseUpdate(path, data, timeoutMs = 3000) {
  try {
    const { getDb } = require('../services/firebaseAdmin');
    const db = getDb();
    await Promise.race([
      db.ref(path).update(data),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Firebase timeout')), timeoutMs)),
    ]);
    return true;
  } catch (err) {
    console.warn(`⚠️  Firebase update failed (${err.message}) — using in-memory store`);
    return false;
  }
}

async function tryFirebaseRead(path, timeoutMs = 3000) {
  try {
    const { getDb } = require('../services/firebaseAdmin');
    const db = getDb();
    const snap = await Promise.race([
      db.ref(path).once('value'),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Firebase timeout')), timeoutMs)),
    ]);
    return snap.exists() ? snap.val() : null;
  } catch (err) {
    console.warn(`⚠️  Firebase read failed (${err.message}) — using in-memory store`);
    return null;
  }
}

// ---- POST /api/journey/start ----
router.post('/start', async (req, res) => {
  try {
    const { userId, userName, userPhone, origin, destination, expectedReturn, contacts, cabDetails } = req.body;

    if (!userId || !origin || !destination) {
      return res.status(400).json({ error: 'userId, origin and destination are required' });
    }

    const journeyId  = uuidv4();
    const shareToken = uuidv4();
    const startTime  = Date.now();
    const returnTs   = expectedReturn || startTime + 60 * 60 * 1000;

    const journeyData = {
      userId, status: 'active', shareToken, startTime,
      expectedReturn: returnTs, checkedInAt: null,
      origin, destination, routeScore: null,
      sosLog: { triggered: false, firedAt: null, method: null, contactsNotified: [] },
      cabDetails: cabDetails || null,
      locations: {},
    };

    // Try Firebase (non-blocking with 3s timeout)
    const fbOk = await tryFirebaseWrite(`journeys/${journeyId}`, journeyData);

    // Always write to memory as backup
    journeyStore.set(journeyId, { ...journeyData, _user: { name: userName, phone: userPhone, contacts: contacts || [] } });
    tokenIndex.set(shareToken, journeyId);

    // Save user + contacts to Firebase in background
    if (fbOk) {
      setImmediate(async () => {
        try {
          const { getDb } = require('../services/firebaseAdmin');
          const db = getDb();
          await db.ref(`users/${userId}`).update({ name: userName || '', phone: userPhone || '', city: 'chennai' });
          if (contacts?.length) {
            const contactsObj = {};
            contacts.forEach((c, i) => { contactsObj[`contact_${i}`] = c; });
            await db.ref(`users/${userId}/contacts`).set(contactsObj);
          }
        } catch (e) { /* silent */ }
      });
    }

    const trackUrl   = `${process.env.BASE_URL}/track.html?token=${shareToken}`;
    const allContacts = contacts || [];

    console.log(`✅ Journey started: ${journeyId} | Firebase: ${fbOk ? 'OK' : 'memory-only'} | Contacts: ${allContacts.length}`);

    // Respond immediately
    res.json({ journeyId, shareToken, trackUrl, smsSent: allContacts.length, startTime, expectedReturn: returnTs });

    // SMS in background
    setImmediate(async () => {
      for (const contact of allContacts) {
        try {
          await sendLocationShare({ contactPhone: contact.phone, userName: userName || 'User', destination: destination.name, trackUrl, eta: returnTs });
          console.log(`📱 SMS sent to ${contact.phone}`);
        } catch (err) {
          console.error(`❌ SMS failed to ${contact.phone}:`, err.message);
        }
      }
    });

  } catch (err) {
    console.error('journey/start error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ---- POST /api/journey/checkin ----
router.post('/checkin', async (req, res) => {
  try {
    const { journeyId } = req.body;
    if (!journeyId) return res.status(400).json({ error: 'journeyId required' });

    const checkedInAt = Date.now();

    // Try Firebase
    await tryFirebaseUpdate(`journeys/${journeyId}`, { status: 'completed', checkedInAt, shareToken: null });

    // Update memory store
    const mem = journeyStore.get(journeyId);
    if (mem) { mem.status = 'completed'; mem.checkedInAt = checkedInAt; }

    // Get journey data for arrival SMS
    let journey = mem;
    if (!journey) {
      journey = await tryFirebaseRead(`journeys/${journeyId}`);
    }

    const contacts = journey?._user?.contacts || [];
    const userName  = journey?._user?.name || 'User';
    const destName  = journey?.destination?.name || 'destination';

    console.log(`✅ Journey completed: ${journeyId}`);
    res.json({ success: true, checkedInAt });

    // Arrival SMS in background
    setImmediate(async () => {
      for (const contact of contacts) {
        try {
          await sendArrival({ contactPhone: contact.phone, userName, destination: destName, arrivedAt: checkedInAt });
        } catch (err) {
          console.error(`Arrival SMS failed to ${contact.phone}:`, err.message);
        }
      }
    });
  } catch (err) {
    console.error('journey/checkin error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ---- GET /api/journey/:journeyId ----
router.get('/:journeyId', async (req, res) => {
  try {
    const { journeyId } = req.params;
    const mem = journeyStore.get(journeyId);
    if (mem) return res.json(mem);
    const fbData = await tryFirebaseRead(`journeys/${journeyId}`);
    if (fbData) return res.json(fbData);
    res.status(404).json({ error: 'Journey not found' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---- POST /api/journey/location ----
router.post('/location', async (req, res) => {
  try {
    const { journeyId, lat, lng, accuracy } = req.body;
    if (!journeyId || lat === undefined || lng === undefined) {
      return res.status(400).json({ error: 'journeyId, lat, lng required' });
    }
    if (accuracy && accuracy > 50) return res.json({ skipped: true, reason: 'accuracy_too_low' });

    const ts = Date.now();

    // Write to Firebase (non-blocking)
    tryFirebaseWrite(`journeys/${journeyId}/locations/${ts}`, { lat, lng, accuracy: accuracy || 0 }, 2000);

    // Write to memory
    const mem = journeyStore.get(journeyId);
    if (mem) {
      if (!mem.locations) mem.locations = {};
      mem.locations[ts] = { lat, lng, accuracy: accuracy || 0 };
      // Keep only last 50 locations in memory
      const keys = Object.keys(mem.locations);
      if (keys.length > 50) delete mem.locations[keys[0]];
    }

    res.json({ written: true, ts });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = { router, journeyStore, tokenIndex };
