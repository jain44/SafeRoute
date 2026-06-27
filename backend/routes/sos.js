const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const { sendSOSToContact, sendSOSToPolice } = require('../services/twilioService');
const policeNodes = require('../data/policeNodes.json');

const sosLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 3,
  keyGenerator: (req) => req.body.journeyId || req.ip,
  message: { error: 'SOS rate limit reached for this journey' },
});

// POST /api/sos
router.post('/', sosLimiter, async (req, res) => {
  try {
    const { journeyId, method = 'manual' } = req.body;
    if (!journeyId) return res.status(400).json({ error: 'journeyId required' });

    // Look up journey from memory store first
    const journeyStore = req.app.get('journeyStore');
    let journey = journeyStore?.get(journeyId);

    // Fallback to Firebase
    if (!journey) {
      try {
        const { getDb } = require('../services/firebaseAdmin');
        const db = getDb();
        const snap = await Promise.race([
          db.ref(`journeys/${journeyId}`).once('value'),
          new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000)),
        ]);
        if (snap.exists()) journey = snap.val();
      } catch (e) { /* silent */ }
    }

    if (!journey) return res.status(404).json({ error: 'Journey not found' });
    if (journey.sosLog?.triggered) {
      return res.json({ alreadyTriggered: true, firedAt: journey.sosLog.firedAt });
    }

    // Get latest location
    let lat = journey.origin?.lat || 0;
    let lng = journey.origin?.lng || 0;
    if (journey.locations) {
      const locs = Object.entries(journey.locations);
      if (locs.length) {
        locs.sort((a, b) => parseInt(b[0]) - parseInt(a[0]));
        lat = locs[0][1].lat;
        lng = locs[0][1].lng;
      }
    }

    const contacts = journey._user?.contacts || [];
    const sosContacts = contacts.filter(c => c.isSosContact);
    const userName = journey._user?.name || 'User';
    const userPhone = journey._user?.phone || '';
    const notifiedPhones = [];

    // Mark SOS in memory immediately
    if (journeyStore?.has(journeyId)) {
      const mem = journeyStore.get(journeyId);
      mem.status = 'sos_triggered';
      if (!mem.sosLog) mem.sosLog = {};
      mem.sosLog.triggered = true;
      mem.sosLog.firedAt = Date.now();
      mem.sosLog.method = method;
      mem.sosLog.contactsNotified = [];
    }

    console.log(`🚨 SOS triggered for journey ${journeyId} via ${method}`);
    res.json({ success: true, notifiedCount: sosContacts.length, lastLocation: { lat, lng } });

    // Send SMS in background
    setImmediate(async () => {
      for (const contact of sosContacts) {
        try {
          await sendSOSToContact({ contactPhone: contact.phone, userName, lat, lng, startTime: journey.startTime, expectedReturn: journey.expectedReturn });
          notifiedPhones.push(contact.phone);
          console.log(`📱 SOS SMS sent to ${contact.phone}`);
        } catch (err) { console.error('SOS SMS failed:', err.message); }
      }

      // Police node
      const police = policeNodes['chennai']?.[0];
      if (police) {
        try {
          await sendSOSToPolice({ policePhone: police.phone, userName, userPhone, lat, lng, expectedReturn: journey.expectedReturn });
          console.log(`🚔 Police SMS sent to ${police.name}`);
        } catch (err) { console.error('Police SMS failed:', err.message); }
      }

      // Update Firebase in background
      try {
        const { getDb } = require('../services/firebaseAdmin');
        const db = getDb();
        await db.ref(`journeys/${journeyId}`).update({
          status: 'sos_triggered',
          'sosLog/triggered': true,
          'sosLog/firedAt': Date.now(),
          'sosLog/method': method,
          'sosLog/contactsNotified': notifiedPhones,
        });
      } catch (e) { /* silent */ }
    });

  } catch (err) {
    console.error('SOS error:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
