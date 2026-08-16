# Place Crowd Tracker
Beginner-friendly guide to run and understand this project.

## What This Project Does
This app predicts crowd level for a selected place and time by combining:
- Traffic score
- Weather modifier
- Event boost
- Time weight

## Concept of the solution
The system combines real-time and contextual signals to estimate crowd level:
1. User selects a place and time in the frontend.
2. Backend collects traffic, weather, and event signals.
3. A time-based weight is applied to reflect hourly crowd behavior.
4. Signals are merged into one `crowdScore`.
5. Score is classified into a readable crowd level and returned with a breakdown.

It includes:
- Frontend: React + Vite UI
- Backend: Node + Express API
- DB: MongoDB (for users/admin/auth data)

## Project Structure
```
backend/
  server.js                  # API entry point
  routes/
    auth.js                  # Signup/login/verification routes
    admin.js                 # Admin summary route
    crowdRoutes.js           # Prediction + insights + location routes
  services/
    geocodeService.js        # placeName -> coordinates
    trafficService.js        # traffic score
    weatherService.js        # weather modifier
    eventService.js          # events boost
    timeService.js           # time weight + classify(level)
    locationService.js       # nearby famous locations
    adminLocationService.js  # state/district/town options
  lib/
    db.js                    # Mongo connection/indexes
    store.js                 # user CRUD + admin bootstrap
    auth.js                  # auth/session helpers + middleware
  config/mailer.js           # SMTP email sender
  utils/otp.js               # OTP generator

frontend/
  index.html                 # app shell + favicon link
  vite.config.js             # /api proxy to backend
  src/
    main.jsx                 # React entry
    App.jsx                  # main app flow and API calls
    auth/
      AuthPage.jsx           # auth UI
      AdminPage.jsx          # admin dashboard UI
      authApi.js             # auth/admin API wrappers
    components/
      PredictionResult.jsx   # prediction cards + details UI
    styles.css               # full UI styling
```

## Setup
### 1) Backend env
Copy and fill env file:
```bash
cd backend
copy .env.example .env
```
Set your real API keys and SMTP credentials in `backend/.env`.

### 1.1) Firebase setup (for Google sign-in)
You need both frontend and backend Firebase configs.

Frontend:
```bash
cd frontend
copy .env.example .env
```
Set in `frontend/.env`:
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_APP_ID`

Backend:
In `backend/.env`, set:
- `FIREBASE_PROJECT_ID`
- `FIREBASE_CLIENT_EMAIL`
- `FIREBASE_PRIVATE_KEY`

Notes:
- Enable **Google** provider in Firebase Console -> Authentication -> Sign-in method.
- Add your local domain (for example `localhost`) in Firebase authorized domains.
- `FIREBASE_PRIVATE_KEY` must keep `\\n` escaped newlines as shown in `.env.example`.

### 2) Install dependencies
```bash
cd backend
npm install

cd ..\frontend
npm install
```

### 3) Run app
Terminal 1:
```bash
cd backend
npm run dev
```

Terminal 2:
```bash
cd frontend
npm run dev
```

Open `http://localhost:5173`.

## How Prediction Result Is Connected (End-to-End)
1. UI submit in `frontend/src/App.jsx` calls `predictCrowd()`.
2. Request goes to `POST /api/crowd/predict` (proxied by Vite).
3. `backend/routes/crowdRoutes.js` handles route.
4. `computeSnapshot()` calls services in parallel:
   - `trafficService`
   - `weatherService`
   - `eventService`
5. Route gets `timeWeight` from `timeService` and computes final score.
6. Backend responds with:
   - `crowdScore`
   - `level`
   - `breakdown`
   - `location`
7. Frontend stores response in `result` state and renders `PredictionResult` cards.
8. Clicking a card in `PredictionResult.jsx` opens that metric's details/insights.

## API Summary
- `GET /api/health`
- `POST /api/auth/send-verification`
- `POST /api/auth/verify`
- `POST /api/auth/signup`
- `POST /api/auth/signin` (also `/login`)
- `POST /api/auth/google`
- `GET /api/auth/me`
- `POST /api/auth/logout`
- `GET /api/admin/summary`
- `GET /api/crowd/location-options`
- `GET /api/crowd/locations`
- `POST /api/crowd/predict`
- `POST /api/crowd/insights`

## Beginner Tip
If you want to trace one feature, always follow this order:
`UI component -> App API function -> backend route -> service -> response shape -> UI render`.
