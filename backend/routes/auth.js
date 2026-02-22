const express = require("express");
const { getUsers, createUser, findUserByEmail } = require("../lib/store");
const { createTransporter, getSmtpConfig } = require("../config/mailer");
const { generateOTP } = require("../utils/otp");
const { verifyFirebaseIdToken, verifyGoogleIdToken, verifyGoogleAccessToken } = require("../lib/firebaseAdmin");
const {
  sessions,
  verificationCodes,
  verifiedContacts,
  normalizeEmail,
  hashPassword,
  makeToken,
  publicUser,
  decideRole,
  authMiddleware
} = require("../lib/auth");

const router = express.Router();

function makeVerifyKey({ purpose, method, value }) {
  return `${purpose}:${method}:${value}`;
}

async function sendEmailOtp(email, code, purpose) {
  const { from } = getSmtpConfig();
  const transporter = createTransporter();

  await transporter.sendMail({
    from,
    to: email,
    subject: `Your verification code for ${purpose}`,
    text: `Your OTP is ${code}`
  });
}

async function issueAndSendCode({ method, valueRaw, purpose }) {
  const value = normalizeEmail(valueRaw);
  if (!value) throw new Error("Provide a valid value");

  const code = generateOTP();
  const key = makeVerifyKey({ purpose, method, value });

  verificationCodes.set(key, {
    code,
    expiresAt: Date.now() + 10 * 60 * 1000,
    purpose,
    method,
    value
  });

  await sendEmailOtp(value, code, purpose);

  return value;
}

function verifyStoredCode({ method, valueRaw, code, purpose }) {
  const value = normalizeEmail(valueRaw);
  const key = makeVerifyKey({ purpose, method, value });
  const stored = verificationCodes.get(key);

  if (!stored || stored.code !== String(code || "").trim() || Date.now() > stored.expiresAt) {
    return { ok: false, value: "", key };
  }

  verificationCodes.delete(key);
  return { ok: true, value, key };
}

router.post("/send-verification", async (req, res) => {
  try {
    const method = String(req.body.method || "").toLowerCase();
    const valueRaw = String(req.body.value || "").trim();
    const purpose = String(req.body.purpose || "signup").toLowerCase();

    if (method !== "email") {
      return res.status(400).json({ message: "Only email verification is enabled" });
    }

    await issueAndSendCode({ method, valueRaw, purpose });
    return res.json({ message: "Verification code sent to email" });
  } catch (err) {
    return res.status(500).json({ message: err.message || "Failed to send verification code" });
  }
});

router.post("/verify", (req, res) => {
  const method = String(req.body.method || "").toLowerCase();
  const valueRaw = String(req.body.value || "").trim();
  const code = String(req.body.code || "").trim();
  const purpose = String(req.body.purpose || "signup").toLowerCase();

  const checked = verifyStoredCode({ method, valueRaw, code, purpose });
  if (!checked.ok) {
    return res.status(400).json({ message: "Invalid or expired code" });
  }

  verifiedContacts.add(makeVerifyKey({ purpose, method, value: checked.value }));
  return res.json({ message: `${method} verified successfully` });
});

router.post("/signup", async (req, res) => {
  const name = String(req.body.name || "").trim();
  const email = normalizeEmail(req.body.email || "");
  const password = String(req.body.password || "");
  const verifyMethod = String(req.body.verifyMethod || "").toLowerCase();

  if (!name || !email || password.length < 6) {
    return res.status(400).json({ message: "Name, email and password(>=6) are required" });
  }

  if (verifyMethod !== "email") {
    return res.status(400).json({ message: "Only email verification is enabled" });
  }

  const verifyKey = makeVerifyKey({ purpose: "signup", method: "email", value: email });

  if (!verifiedContacts.has(verifyKey)) {
    return res.status(400).json({ message: "Please verify your email before signup" });
  }

  try {
    const users = await getUsers();
    const existing = await findUserByEmail(email);
    if (existing && existing.email === email) {
      return res.status(409).json({ message: "User already exists" });
    }

    const user = await createUser({
      name,
      email,
      passwordHash: hashPassword(password),
      role: decideRole({ email, users }),
      verifiedEmail: true
    });

    verifiedContacts.delete(verifyKey);

    const token = makeToken();
    sessions.set(token, user.id);

    return res.status(201).json({ token, user: publicUser(user) });
  } catch (error) {
    if (error && error.code === 11000) {
      return res.status(409).json({ message: "User already exists" });
    }
    return res.status(500).json({ message: "Failed to create user" });
  }
});

async function signinHandler(req, res) {
  try {
    const identifierRaw = String(req.body.identifier || "").trim();
    const password = String(req.body.password || "");

    if (!identifierRaw || !password) {
      return res.status(400).json({ message: "Identifier and password are required" });
    }

    const email = normalizeEmail(identifierRaw);
    const user = await findUserByEmail(email);

    if (!user || user.passwordHash !== hashPassword(password)) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const token = makeToken();
    sessions.set(token, user.id);

    return res.json({ token, user: publicUser(user) });
  } catch (error) {
    return res.status(500).json({ message: "Signin failed" });
  }
}

router.post("/signin", signinHandler);
router.post("/login", signinHandler);

router.post("/google", async (req, res) => {
  try {
    const idToken = String(req.body.idToken || "").trim();
    const googleIdToken = String(req.body.googleIdToken || "").trim();
    const googleAccessToken = String(req.body.googleAccessToken || "").trim();
    if (!idToken && !googleIdToken && !googleAccessToken) {
      return res.status(400).json({ message: "Google token is required" });
    }

    let decoded;
    try {
      decoded = idToken ? await verifyFirebaseIdToken(idToken) : null;
    } catch {
      decoded = null;
    }
    if (!decoded && googleIdToken) {
      decoded = await verifyGoogleIdToken(googleIdToken);
    }
    if (!decoded && googleAccessToken) {
      decoded = await verifyGoogleAccessToken(googleAccessToken);
    }
    if (!decoded) {
      return res.status(401).json({ message: "Google token verification failed" });
    }

    const email = normalizeEmail(decoded.email || "");
    const name = String(decoded.name || "Google User").trim();

    if (!email) {
      return res.status(400).json({ message: "Google account email is missing" });
    }

    let user = await findUserByEmail(email);
    if (!user) {
      const users = await getUsers();
      user = await createUser({
        name,
        email,
        passwordHash: "",
        role: decideRole({ email, users }),
        verifiedEmail: true
      });
    }

    const token = makeToken();
    sessions.set(token, user.id);
    return res.json({ token, user: publicUser(user) });
  } catch (error) {
    return res.status(401).json({ message: error?.message || "Google token verification failed" });
  }
});

router.get("/me", authMiddleware, (req, res) => {
  return res.json({ user: publicUser(req.user) });
});

router.post("/logout", authMiddleware, (req, res) => {
  sessions.delete(req.token);
  return res.json({ message: "Logged out" });
});

module.exports = router;
