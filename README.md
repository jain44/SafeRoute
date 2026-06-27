# 🛡️ SafeRoute — OneJourney

A mobile-first women's safety web app for Chennai. SafeRoute lets users plan journeys with safety-scored routes, share live tracking links with trusted contacts, and trigger SOS alerts — all from a single Node.js + vanilla JS stack.

---

## 📱 Pages

| Page | File | Purpose |
|---|---|---|
| Splash / Login | `index.html` | Entry point — loads user profile |
| Onboarding | `onboarding.html` | First-time setup: name, phone, emergency contacts |
| Home | `home.html` | Journey planner with area safety strip & quick destinations |
| Route Select | `route-select.html` | Compare 3 route options with safety scores |
| Active Journey | `journey-active.html` | Live GPS tracking, countdown timer, SOS button |
| Tracker | `track.html` | Read-only live map for contacts/family to watch |

---

## ⚙️ How It Works

### 1. Safety Score Engine
Every route gets a **0–100 safety score** computed from three weighted factors:

```
finalScore = (timeScore × 0.40) + (incidentScore × 0.35) + (lightingScore × 0.25)
```

| Factor | Weight | Logic |
|---|---|---|
| **Time of day** | 40% | 100 (6am–7pm) → 70 (7–9pm) → 40 (9–11pm) → 20 (night) |
| **Incident score** | 35% | Seeded pseudo-random per route (v1); real crime data in v2 |
| **Lighting score** | 25% | Seeded pseudo-random per route (v1); Overpass API in v2 |

Labels: 🟢 **Safe** (≥70) · 🟡 **Caution** (40–69) · 🔴 **High Risk** (<40)

Three route variants are always offered: *Fastest Route*, *Via Main Road*, *Quieter Route*.

### 2. Journey Lifecycle
```
Start Journey → GPS tracking → Check-in on arrival
                   ↓ (overdue)
              Auto SOS fires (background checker every 60s)
```

- On start: contacts receive a **live tracking SMS link** via Twilio
- On arrival: contacts receive an **arrival confirmation SMS**
- If the user doesn't check in within the expected time + 2-minute grace: **auto SOS fires**

### 3. SOS System
SOS can be triggered three ways:
- **Manual** — user taps the SOS button in the app
- **Auto** — background server checker fires when journey is overdue
- **Rate-limited** — max 3 SOS triggers per journey per hour

On SOS, the server:
1. Looks up the user's latest GPS coordinates
2. SMSes all contacts marked `isSosContact`
3. SMSes the nearest Chennai police node
4. Updates Firebase journey status to `sos_triggered`

### 4. Data Store
Dual-write strategy — Firebase Realtime Database **and** in-memory Map:
- Firebase writes have a **3-second timeout** to prevent blocking
- If Firebase is unavailable, the in-memory store keeps the app functional
- Location updates keep only the **last 50 points** in memory

### 5. Routing
Uses the **OSRM public API** (`router.project-osrm.org`) for turn-by-turn route geometry — no Google Maps API key needed.

---

## 🗂️ Project Structure

```
SafeRoute/
├── backend/
│   ├── server.js               # Express entry point — serves frontend + API
│   ├── routes/
│   │   ├── journey.js          # Start, check-in, location updates, fetch
│   │   ├── safety.js           # Safety score & multi-route scoring
│   │   ├── sos.js              # Manual SOS trigger (rate-limited)
│   │   └── track.js            # Public tracker endpoint (by shareToken)
│   ├── services/
│   │   ├── firebaseAdmin.js    # Firebase Admin SDK init
│   │   ├── scoreEngine.js      # Safety score formula
│   │   ├── sosChecker.js       # Background auto-SOS (60s interval)
│   │   └── twilioService.js    # SMS templates: share / arrival / SOS
│   ├── data/
│   │   └── policeNodes.json    # Chennai police station contacts
│   ├── package.json
│   └── .env.example            # Environment variable template
└── frontend/
    ├── index.html              # Splash / login
    ├── onboarding.html         # First-time setup
    ├── home.html               # Journey planner
    ├── route-select.html       # Route comparison
    ├── journey-active.html     # Active journey + SOS
    ├── track.html              # Live tracker for contacts
    ├── manifest.json           # PWA manifest
    ├── css/
    │   └── styles.css          # Global design system
    └── js/
        ├── config.js           # API helpers, Firebase REST, localStorage utils
        ├── home.js             # Home page logic
        ├── onboarding.js       # Onboarding flow
        ├── route-select.js     # Route selection + safety scoring
        ├── journey-active.js   # GPS tracking, timer, SOS
        └── track.js            # Tracker page (polling)
```

---

## 🔌 API Reference

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/journey/start` | Start a new journey, send SMS to contacts |
| `POST` | `/api/journey/checkin` | Mark journey complete, send arrival SMS |
| `POST` | `/api/journey/location` | Push a GPS coordinate update |
| `GET` | `/api/journey/:journeyId` | Get full journey data |
| `GET` | `/api/safety/score` | Get safety score for a single route |
| `GET` | `/api/safety/routes` | Get scores for all 3 route variants |
| `POST` | `/api/sos` | Trigger SOS (rate-limited: 3/hr per journey) |
| `GET` | `/api/track/:shareToken` | Get journey data by public share token |
| `GET` | `/api/health` | Health check |

---

## 🚀 Running Locally

### Prerequisites
- Node.js v18+
- A [Firebase](https://console.firebase.google.com/) project with **Realtime Database** enabled
- A [Twilio](https://www.twilio.com/) account with a phone number

### Setup

```bash
cd backend
npm install
cp .env.example .env
# Fill in your credentials in .env
npm run dev
```

The server starts on `http://localhost:3000` and serves the frontend automatically.

> Open `http://localhost:3000` in your browser — no separate frontend server needed.

---

## 🔐 Environment Variables

See [`backend/.env.example`](./backend/.env.example) for all required variables.

| Variable | Description |
|---|---|
| `FIREBASE_PROJECT_ID` | Firebase project ID |
| `FIREBASE_CLIENT_EMAIL` | Service account email |
| `FIREBASE_PRIVATE_KEY` | Service account private key (keep secret) |
| `FIREBASE_DATABASE_URL` | Realtime Database URL |
| `TWILIO_ACCOUNT_SID` | Twilio Account SID |
| `TWILIO_AUTH_TOKEN` | Twilio Auth Token |
| `TWILIO_PHONE_NUMBER` | Your Twilio number (e.g. `+17347245186`) |
| `PORT` | Server port (default: `3000`) |
| `BASE_URL` | Public URL used in tracking SMS links |

> ⚠️ **Never commit your `.env` file.** It is in `.gitignore`.

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, Vanilla JS (no framework) |
| Backend | Node.js, Express |
| Routing | OSRM (open-source, no API key) |
| Real-time DB | Firebase Realtime Database |
| SMS | Twilio |
| Auth / Storage | Firebase Admin SDK + `localStorage` |

---

## 🗺️ Current Scope (Chennai)

- Quick destinations pre-loaded: Anna University, Central Station, T. Nagar, Marina Beach
- Police node database: Chennai stations
- Safety scoring uses coordinate-seeded values (v1). Real-world incident/lighting data planned for v2.

---

## 📄 License

MIT — free to use and adapt.
