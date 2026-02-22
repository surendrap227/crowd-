const crypto = require("crypto");
const { findUserById } = require("./store");

const sessions = new Map();
const verificationCodes = new Map();
const verifiedContacts = new Set();

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function hashPassword(password) {
  return crypto.createHash("sha256").update(String(password || "")).digest("hex");
}

function makeToken() {
  return crypto.randomBytes(24).toString("hex");
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    verifiedEmail: !!user.verifiedEmail
  };
}

function getAdminConfig() {
  return {
    adminEmail: normalizeEmail(process.env.ADMIN_EMAIL || "")
  };
}

function decideRole({ email, users }) {
  const { adminEmail } = getAdminConfig();
  if (adminEmail) {
    if (adminEmail && email === adminEmail) return "admin";
    return "user";
  }

  return users.some((u) => u.role === "admin") ? "user" : "admin";
}

async function authMiddleware(req, res, next) {
  try {
    const auth = String(req.headers.authorization || "");
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    if (!token || !sessions.has(token)) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const userId = sessions.get(token);
    const user = await findUserById(userId);

    if (!user) {
      sessions.delete(token);
      return res.status(401).json({ message: "Session expired" });
    }

    req.user = user;
    req.token = token;
    return next();
  } catch (error) {
    return res.status(500).json({ message: "Authentication error" });
  }
}

function adminMiddleware(req, res, next) {
  if (!req.user || req.user.role !== "admin") {
    return res.status(403).json({ message: "Admin only" });
  }
  return next();
}

module.exports = {
  sessions,
  verificationCodes,
  verifiedContacts,
  normalizeEmail,
  hashPassword,
  makeToken,
  publicUser,
  decideRole,
  authMiddleware,
  adminMiddleware
};
