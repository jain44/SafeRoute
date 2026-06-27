# 🛡️ SafeRoute — Women's Safety Navigation App

SafeRoute is a real-time safety navigation web app designed to help women travel safely. It combines smart route planning, live journey tracking, and instant SOS alerts.

---

## ✨ Features

- **Safe Route Selection** — Choose between fastest, safest, or balanced routes
- **Live Journey Tracking** — Real-time GPS tracking with deviation detection
- **SOS Alerts** — Instantly notify emergency contacts via SMS (Twilio)
- **Journey Timer & Check-ins** — Countdown timer with auto-alert if not checked in
- **Firebase Integration** — Real-time database for live journey state

---

## 🗂️ Project Structure

```
SafeRoute/
├── backend/          # Node.js + Express API
│   ├── routes/       # API route handlers
│   ├── services/     # Business logic (Firebase, Twilio, etc.)
│   ├── data/         # Static/seed data
│   ├── server.js     # Entry point
│   └── .env.example  # Environment variable template
└── frontend/         # Vanilla HTML/CSS/JS client
    ├── css/
    ├── js/
    ├── index.html
    ├── home.html
    ├── route-select.html
    ├── journey-active.html
    ├── onboarding.html
    └── track.html
```

---

## 🚀 Getting Started

### Prerequisites
- Node.js v18+
- A Firebase project with Realtime Database enabled
- A Twilio account for SMS alerts

### Backend Setup

```bash
cd backend
npm install
cp .env.example .env
# Fill in your actual credentials in .env
npm run dev
```

### Frontend
Open `frontend/index.html` directly in a browser, or serve it via a local server:

```bash
npx serve frontend
```

---

## 🔐 Environment Variables

See [`backend/.env.example`](./backend/.env.example) for all required variables.

| Variable | Description |
|---|---|
| `FIREBASE_PROJECT_ID` | Your Firebase project ID |
| `FIREBASE_CLIENT_EMAIL` | Service account email |
| `FIREBASE_PRIVATE_KEY` | Service account private key |
| `FIREBASE_DATABASE_URL` | Realtime Database URL |
| `TWILIO_ACCOUNT_SID` | Twilio Account SID |
| `TWILIO_AUTH_TOKEN` | Twilio Auth Token |
| `TWILIO_PHONE_NUMBER` | Your Twilio phone number |
| `PORT` | Server port (default: 3000) |

> ⚠️ **Never commit your `.env` file.** It is listed in `.gitignore`.

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, Vanilla JavaScript |
| Backend | Node.js, Express |
| Real-time DB | Firebase Realtime Database |
| SMS Alerts | Twilio |
| Auth/Storage | Firebase Admin SDK |

---

## 📄 License

MIT License — feel free to use and adapt this project.
