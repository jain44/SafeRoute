const express = require('express');
const router = express.Router();

// GET /api/track/:shareToken
router.get('/:shareToken', async (req, res) => {
  try {
    const { shareToken } = req.params;

    // 1. Check in-memory store first (always available)
    const tokenIndex  = req.app.get('tokenIndex');
    const journeyStore = req.app.get('journeyStore');

    let journeyId = tokenIndex?.get(shareToken);
    let journey   = journeyId ? journeyStore?.get(journeyId) : null;

    // 2. Try Firebase if not in memory
    if (!journey) {
      try {
        const { getDb } = require('../services/firebaseAdmin');
        const db = getDb();
        const snap = await Promise.race([
          db.ref('journeys').orderByChild('shareToken').equalTo(shareToken).limitToFirst(1).once('value'),
          new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000)),
        ]);
        if (snap.exists()) {
          const entries = Object.entries(snap.val());
          journeyId = entries[0][0];
          journey   = entries[0][1];
        }
      } catch (e) {
        console.warn('Firebase track read failed:', e.message);
      }
    }

    if (!journey) {
      return res.status(404).json({ error: 'Tracking link not found or expired' });
    }

    // Build latest location from memory or Firebase locations map
    let latestLocation = null;
    if (journey.locations) {
      const entries = Object.entries(journey.locations);
      if (entries.length) {
        entries.sort((a, b) => parseInt(b[0]) - parseInt(a[0]));
        latestLocation = { timestamp: parseInt(entries[0][0]), ...entries[0][1] };
      }
    }

    const userName = journey._user?.name || journey.userName || 'User';

    res.json({
      journeyId,
      userName,
      status:         journey.status,
      origin:         journey.origin,
      destination:    journey.destination,
      startTime:      journey.startTime,
      expectedReturn: journey.expectedReturn,
      checkedInAt:    journey.checkedInAt,
      sosLog: journey.sosLog ? {
        triggered: journey.sosLog.triggered,
        firedAt:   journey.sosLog.firedAt,
        method:    journey.sosLog.method,
      } : null,
      cabDetails:    journey.cabDetails,
      latestLocation,
    });
  } catch (err) {
    console.error('track error:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
