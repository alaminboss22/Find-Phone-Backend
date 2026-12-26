const express = require("express");
const { randomUUID } = require("crypto");
const { getFirebaseAdmin } = require("../firebase");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth);
const db = () => getFirebaseAdmin().firestore();
const allowedTypes = new Set(["LOCK", "ALARM", "MESSAGE"]);

router.post("/:deviceId", async (req, res) => {
  try {
    const ref = db().collection("devices").doc(req.params.deviceId);
    const device = await ref.get();
    if (!device.exists || device.data().ownerUid !== req.user.uid) return res.status(404).json({ error: "Device not found." });
    const type = String(req.body?.type || "").toUpperCase();
    if (!allowedTypes.has(type)) return res.status(400).json({ error: "Allowed commands: LOCK, ALARM, MESSAGE." });
    const payload = {};
    if (type === "MESSAGE") {
      const message = String(req.body?.message || "").trim();
      if (!message || message.length > 180) return res.status(400).json({ error: "Message must be 1 to 180 characters." });
      payload.message = message;
    }
    const commandId = randomUUID();
    await db().collection("commands").doc(commandId).set({
      commandId, deviceId: req.params.deviceId, ownerUid: req.user.uid,
      type, payload, status: "pending",
      createdAt: getFirebaseAdmin().firestore.FieldValue.serverTimestamp()
    });
    res.status(201).json({ ok: true, commandId, status: "pending" });
  } catch (error) {
    res.status(500).json({ error: "Could not create command." });
  }
});

router.get("/:deviceId/pending", async (req, res) => {
  try {
    const device = await db().collection("devices").doc(req.params.deviceId).get();
    if (!device.exists || device.data().ownerUid !== req.user.uid) return res.status(404).json({ error: "Device not found." });
    const snap = await db().collection("commands")
      .where("deviceId", "==", req.params.deviceId)
      .where("ownerUid", "==", req.user.uid)
      .where("status", "==", "pending").limit(20).get();
    res.json({ commands: snap.docs.map(d => d.data()) });
  } catch (error) {
    res.status(500).json({ error: "Could not fetch commands." });
  }
});

router.post("/:deviceId/:commandId/ack", async (req, res) => {
  try {
    const ref = db().collection("commands").doc(req.params.commandId);
    const command = await ref.get();
    if (!command.exists || command.data().deviceId !== req.params.deviceId || command.data().ownerUid !== req.user.uid) {
      return res.status(404).json({ error: "Command not found." });
    }
    const status = ["completed", "failed"].includes(req.body?.status) ? req.body.status : "failed";
    await ref.update({ status, result: String(req.body?.result || "").slice(0, 200), acknowledgedAt: getFirebaseAdmin().firestore.FieldValue.serverTimestamp() });
    res.json({ ok: true, status });
  } catch (error) {
    res.status(500).json({ error: "Could not acknowledge command." });
  }
});

module.exports = router;
