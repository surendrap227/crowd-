const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { usersCollection } = require("./db");

const DATA_DIR = path.join(__dirname, "..", "data");
const PLACES_PATH = path.join(DATA_DIR, "data.json");

function safeReadJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, "utf-8");
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
}

function readPlaces() {
  const parsed = safeReadJson(PLACES_PATH, { places: [] });
  return Array.isArray(parsed.places) ? parsed.places : [];
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function hashPassword(password) {
  return crypto.createHash("sha256").update(String(password || "")).digest("hex");
}

async function getUsers() {
  return usersCollection().find({}).sort({ id: 1 }).toArray();
}

async function findUserById(id) {
  return usersCollection().findOne({ id: Number(id) });
}

async function findUserByEmail(email) {
  if (!email) return null;
  return usersCollection().findOne({ email });
}

async function createUser(userPayload) {
  const lastUser = await usersCollection()
    .find({}, { projection: { id: 1 } })
    .sort({ id: -1 })
    .limit(1)
    .next();

  const user = {
    id: (lastUser?.id || 0) + 1,
    ...userPayload
  };

  await usersCollection().insertOne(user);
  return user;
}

async function ensureAdminUserFromEnv() {
  const adminEmail = normalizeEmail(process.env.ADMIN_EMAIL || "");
  const adminPassword = String(process.env.ADMIN_PASSWORD || "").trim();

  if (!adminEmail || !adminPassword) {
    return { skipped: true };
  }

  const passwordHash = hashPassword(adminPassword);
  const existing = await usersCollection().findOne({ email: adminEmail });

  if (existing) {
    await usersCollection().updateOne(
      { _id: existing._id },
      {
        $set: {
          role: "admin",
          passwordHash,
          verifiedEmail: true,
          name: existing.name || "Admin"
        }
      }
    );
    return { skipped: false, created: false, email: adminEmail };
  }

  const lastUser = await usersCollection()
    .find({}, { projection: { id: 1 } })
    .sort({ id: -1 })
    .limit(1)
    .next();

  const adminUser = {
    id: (lastUser?.id || 0) + 1,
    name: "Admin",
    email: adminEmail,
    passwordHash,
    role: "admin",
    verifiedEmail: true
  };

  await usersCollection().insertOne(adminUser);
  return { skipped: false, created: true, email: adminEmail };
}

module.exports = {
  readPlaces,
  getUsers,
  findUserById,
  findUserByEmail,
  createUser,
  ensureAdminUserFromEnv
};
