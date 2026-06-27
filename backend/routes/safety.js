const express = require('express');
const router = express.Router();
const { calculateScore, calculateRoutesScore } = require('../services/scoreEngine');

// In-memory cache: key = `${routeHash}_${hourSlot}`, value = { result, expiresAt }
const scoreCache = new Map();

// GET /api/safety/score?originLat=&originLng=&destLat=&destLng=&time=
router.get('/score', (req, res) => {
  try {
    const { originLat, originLng, destLat, destLng, time } = req.query;

    if (!originLat || !originLng || !destLat || !destLng) {
      return res.status(400).json({ error: 'originLat, originLng, destLat, destLng are required' });
    }

    const oLat = parseFloat(originLat);
    const oLng = parseFloat(originLng);
    const dLat = parseFloat(destLat);
    const dLng = parseFloat(destLng);
    const hour = time !== undefined ? parseInt(time) : new Date().getHours();

    // Check cache
    const cacheKey = `${Math.round(oLat * 100)}_${Math.round(oLng * 100)}_${Math.round(dLat * 100)}_${Math.round(dLng * 100)}_${hour}`;
    const cached = scoreCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      return res.json({ ...cached.result, cached: true });
    }

    const result = calculateScore(oLat, oLng, dLat, dLng, hour);

    // Cache for 15 minutes
    scoreCache.set(cacheKey, {
      result,
      expiresAt: Date.now() + 15 * 60 * 1000,
    });

    res.json({ ...result, cached: false });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/safety/routes?originLat=&originLng=&destLat=&destLng=&time=
// Returns scores for all 3 route alternatives
router.get('/routes', (req, res) => {
  try {
    const { originLat, originLng, destLat, destLng, time } = req.query;

    if (!originLat || !originLng || !destLat || !destLng) {
      return res.status(400).json({ error: 'originLat, originLng, destLat, destLng are required' });
    }

    const oLat = parseFloat(originLat);
    const oLng = parseFloat(originLng);
    const dLat = parseFloat(destLat);
    const dLng = parseFloat(destLng);
    const hour = time !== undefined ? parseInt(time) : new Date().getHours();

    const routes = calculateRoutesScore(oLat, oLng, dLat, dLng, hour);
    res.json({ routes });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
