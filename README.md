# Find Phone Backend

Node.js + Express API for the Find Phone Android app and its User/Admin web panels.

## Current foundation

- Firebase Authentication ID-token verification on all device and command APIs.
- Owner-scoped device registration and listing.
- Offline location batch sync (1–500 points per request).
- Owner-scoped location history retrieval.
- Remote command queue for LOCK, ALARM and MESSAGE, with acknowledgement.
- Helmet security headers, CORS allow-list and basic rate limiting.
- Render Blueprint configuration and health endpoint.

Safety and platform limits: this backend only accepts requests authenticated to the device owner's Firebase account. It is not a covert tracker. Android must obtain clear user permission for location and notifications. Remote commands require the enrolled device to be online. A LOCK command can only be executed by the Android app when Android permissions or Device Owner policy allow it; this API cannot bypass Android security, force-stop, power-off, recovery or factory reset.

## 1. Create Firebase project

1. Create a Firebase project.
2. Enable Authentication and choose sign-in methods (Email/Password is a straightforward start).
3. Create a Cloud Firestore database.
4. In Firebase Project Settings > Service accounts, generate a private service-account key.
5. Keep the JSON key private. Never commit it to GitHub or put it in the APK.
6. Apply the rules from firestore.rules in Firestore Rules.

## 2. Local setup

Use Node.js 20 or newer.

    npm install
    cp .env.example .env
    npm run check
    npm start

Fill the Firebase values in .env. For FIREBASE_PRIVATE_KEY, preserve newlines as backslash-n if entering it on one line. Never commit .env.

## 3. Deploy on Render

1. In Render, choose New > Blueprint and connect this repository.
2. Review the service named find-phone-backend.
3. Add the three Firebase environment values from the service account: FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY.
4. Set CORS_ORIGINS to the exact HTTPS origins of the User and Admin web panels (comma-separated). For Android-only testing, this can be left empty.
5. Deploy and open https://YOUR-SERVICE.onrender.com/health. It should return {"ok":true}.

Do not paste Firebase credentials into chat, source files, GitHub commits, or the APK.

## 4. API

Every /api request requires an Authorization header with a Firebase ID token: Bearer FIREBASE_ID_TOKEN.

### Register a device
POST /api/devices/register

    {
      "deviceId": "app-generated-device-id",
      "deviceName": "My Android",
      "model": "Android model",
      "androidVersion": "Android 11",
      "fcmToken": "optional-fcm-registration-token"
    }

### List my devices
GET /api/devices

### Sync offline locations
POST /api/devices/{deviceId}/locations/sync

    {
      "locations": [
        {
          "latitude": 23.8103,
          "longitude": 90.4125,
          "accuracyMeters": 18,
          "batteryPercent": 78,
          "recordedAt": 1798300000000
        }
      ]
    }

The Android app should store permitted location samples locally while offline and upload them in batches when connectivity returns. Use sensible sampling intervals and a clear in-app location indicator.

### Read location history
GET /api/devices/{deviceId}/locations?limit=50

### Create a remote command
POST /api/commands/{deviceId}

LOCK or ALARM:
    { "type": "LOCK" }

MESSAGE:
    { "type": "MESSAGE", "message": "This phone is lost. Please contact its owner." }

### Device polls pending commands
GET /api/commands/{deviceId}/pending

### Acknowledge a command
POST /api/commands/{deviceId}/{commandId}/ack

    { "status": "completed", "result": "Command handled by Android" }

Allowed acknowledgement status values: completed, failed.

## 5. Important next steps

This is the first backend foundation, not a finished production service. Before real-world use, add Firebase App Check where supported, stronger device enrollment/pairing, audit logs, retention/deletion controls, FCM push delivery, Firestore indexes, automated tests and monitoring. The Android APK and web panels have not yet been created or connected.
