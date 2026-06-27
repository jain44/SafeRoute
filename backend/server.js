require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const { initFirebase } = require('./services/firebaseAdmin');
const { startSOSChecker } = require('./services/sosChecker');

// Initialize Firebase
initFirebase();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Serve frontend static files
app.use(express.static(path.join(__dirname, '../frontend')));

// API Routes
const journeyModule = require('./routes/journey');
app.use('/api/journey', journeyModule.router);
app.use('/api/safety', require('./routes/safety'));
app.use('/api/sos', require('./routes/sos'));
app.use('/api/track', require('./routes/track'));

// Share journey store with track + sos routes
app.set('journeyStore', journeyModule.journeyStore);
app.set('tokenIndex', journeyModule.tokenIndex);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'SafeRoute API', timestamp: new Date().toISOString() });
});

// Fallback: serve frontend for any unknown route
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'Not found' });
  }
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// Start server
app.listen(PORT, () => {
  console.log(`\n🛡️  SafeRoute API running on http://localhost:${PORT}`);
  console.log(`📱 Open the app at: http://localhost:${PORT}`);
  console.log(`🔗 Tracking page at: http://localhost:${PORT}/track.html?token=<token>\n`);

  // Start passive SOS background checker
  startSOSChecker();
});

module.exports = app;
