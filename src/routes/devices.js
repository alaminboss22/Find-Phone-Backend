const express = require("express");
const { randomUUID } = require("crypto");
const { getFirebaseAdmin } = require("../firebase");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth);
const db = () => getFirebaseAdmin().firestore();

router.post("/register", async (req, res) => {
  try {
    const { deviceId, deviceName, model, androidVersion, fcmToken } = req.body || {};
    if (typeof deviceId !== "string" || !/^[A-Za-z0-9_-]{8,80}$/.test(deviceId)) {
      return res.status(400).json({ error: "deviceId must be an app-generated identifier." });
    }
    const firestore = db();
    const ref = firestore.collection("devices").doc(deviceId);
    const result = await firestore.runTransaction(async tx => {
      const existing = await tx.get(ref);
      if (existing.exists && existing.data().ownerUid !== req.user.uid) return false;
      const now = getFirebaseAdmin().firestore.FieldValue.serverTimestamp();
      tx.set(ref, {
        ownerUid: req.user.uid,
        deviceId,
        deviceName: String(deviceName || "Android device").slice(0, 80),
        model: String(model || "Unknown").slice(0, 80),
        androidVersion: String(androidVersion || "Unknown").slice(0, 40),
        fcmToken: typeof fcmToken === "string" ? fcmToken.slice(0, 4096) : null,
        registeredAt: existing.exists ? existing.data().registeredAt : now,
        lastSeenAt: now,
        status: "registered"
      }, { merge: true });
      return true;
    });
    if (!result) return res.status(409).json({ error: "This device is already linked to another account." });
    res.status(201).json({ ok: true, deviceId });
  } catch (error) {
    res.status(500).json({ error: "Could not register device." });
  }
});

router.get("/", async (req, res) => {
  try {
    const snap = await db().collection("devices").where("ownerUid", "==", req.user.uid).get();
    const devices = snap.docs.map(d => {
      const v = d.data();
      return { deviceId: d.id, deviceName: v.deviceName, model: v.model, androidVersion: v.androidVersion, status: v.status, lastSeenAt: v.lastSeenAt || null };
    });
    res.json({ devices });
  } catch (error) {
    res.status(500).json({ error: "Could not load devices." });
  }
});

router.post("/:deviceId/locations/sync", async (req, res) => {
  try {
    const ref = db().collection("devices").doc(req.params.deviceId);
    const device = await ref.get();
    if (!device.exists || device.data().ownerUid !== req.user.uid) return res.status(404).json({ error: "Device not found." });
    const points = req.body && req.body.locations;
    if (!Array.isArray(points) || points.length < 1 || points.length > 500) {
      return res.status(400).json({ error: "Send between 1 and 500 location records." });
    }
    const batch = db().batch();
    const history = ref.collection("locationHistory");
    for (const p of points) {
      if (!Number.isFinite(p.latitude) || !Number.isFinite(p.longitude) ||
          p.latitude < -90 || p.latitude > 90 || p.longitude < -180 || p.longitude > 180) {
        return res.status(400).json({ error: "Invalid latitude or longitude." });
      }
      const recordedAt = Number.isFinite(p.recordedAt) ? new Date(p.recordedAt) : new Date();
      if (Number.isNaN(recordedAt.getTime())) return res.status(400).json({ error: "Invalid recordedAt timestamp." });
      const doc = history.doc(randomUUID());
      batch.set(doc, {
        latitude: p.latitude, longitude: p.longitude,
        accuracyMeters: Number.isFinite(p.accuracyMeters) ? Math.max(0, p.accuracyMeters) : null,
        batteryPercent: Number.isFinite(p.batteryPercent) ? Math.min(100, Math.max(0, p.batteryPercent)) : null,
        recordedAt, receivedAt: getFirebaseAdmin().firestore.FieldValue.serverTimestamp()
      });
    }
    batch.update(ref, { lastSeenAt: getFirebaseAdmin().firestore.FieldValue.serverTimestamp(), status: "online" });
    await batch.commit();
    res.json({ ok: true, synced: points.length });
  } catch (error) {
    res.status(500).json({ error: "Location sync failed." });
  }
});

router.get("/:deviceId/locations", async (req, res) => {
  try {
    const ref = db().collection("devices").doc(req.params.deviceId);
    const device = await ref.get();
    if (!device.exists || device.data().ownerUid !== req.user.uid) return res.status(404).json({ error: "Device not found." });
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const snap = await ref.collection("locationHistory").orderBy("recordedAt", "desc").limit(limit).get();
    res.json({ locations: snap.docs.map(d => ({ id: d.id, ...d.data() })) });
  } catch (error) {
    res.status(500).json({ error: "Could not load location history." });
  }
});

module.exports = router;
