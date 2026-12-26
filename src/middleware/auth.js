const { getFirebaseAdmin } = require("../firebase");

async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    if (!header.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Missing Firebase ID token." });
    }
    const token = header.slice(7);
    const decoded = await getFirebaseAdmin().auth().verifyIdToken(token);
    req.user = { uid: decoded.uid, email: decoded.email || null };
    next();
  } catch (error) {
    return res.status(401).json({ error: "Invalid or expired authentication token." });
  }
}

module.exports = { requireAuth };
