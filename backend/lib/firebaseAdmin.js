const admin = require("firebase-admin");
const axios = require("axios");

let initialized = false;

function getFirebaseCredentials() {
  const projectId = String(process.env.FIREBASE_PROJECT_ID || "").trim();
  const clientEmail = String(process.env.FIREBASE_CLIENT_EMAIL || "").trim();
  const privateKeyRaw = String(process.env.FIREBASE_PRIVATE_KEY || "").trim();
  const privateKey = privateKeyRaw.replace(/\\n/g, "\n");

  return { projectId, clientEmail, privateKey };
}

function initializeFirebaseAdmin() {
  if (initialized) return;

  const { projectId, clientEmail, privateKey } = getFirebaseCredentials();
  if (!projectId || !clientEmail || !privateKey) {
    throw new Error("Firebase Admin is not configured. Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY.");
  }

  admin.initializeApp({
    credential: admin.credential.cert({
      projectId,
      clientEmail,
      privateKey
    })
  });

  initialized = true;
}

async function verifyWithFirebaseRest(idToken) {
  const webApiKey = String(process.env.FIREBASE_WEB_API_KEY || "").trim();
  if (!webApiKey) {
    throw new Error("Firebase is not configured. Set Firebase Admin credentials or FIREBASE_WEB_API_KEY.");
  }

  const url = `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(webApiKey)}`;
  const { data } = await axios.post(url, { idToken: String(idToken || "").trim() });
  const user = Array.isArray(data?.users) ? data.users[0] : null;
  if (!user) {
    throw new Error("Invalid Firebase token");
  }

  return {
    uid: user.localId,
    email: user.email,
    name: user.displayName || "",
    email_verified: !!user.emailVerified
  };
}

async function verifyFirebaseIdToken(idToken) {
  try {
    initializeFirebaseAdmin();
    return await admin.auth().verifyIdToken(String(idToken || "").trim());
  } catch (error) {
    if (String(error.message || "").includes("Firebase Admin is not configured")) {
      return verifyWithFirebaseRest(idToken);
    }
    throw error;
  }
}

async function verifyGoogleIdToken(googleIdToken) {
  const token = String(googleIdToken || "").trim();
  if (!token) {
    throw new Error("Google id token is required");
  }

  const url = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`;
  const { data } = await axios.get(url);
  if (!data?.email) {
    throw new Error("Google token has no email");
  }

  return {
    uid: data.sub,
    email: data.email,
    name: data.name || "",
    email_verified: String(data.email_verified || "").toLowerCase() === "true"
  };
}

async function verifyGoogleAccessToken(googleAccessToken) {
  const token = String(googleAccessToken || "").trim();
  if (!token) {
    throw new Error("Google access token is required");
  }

  const { data } = await axios.get("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${token}` }
  });

  if (!data?.email) {
    throw new Error("Google access token has no email");
  }

  return {
    uid: data.sub,
    email: data.email,
    name: data.name || "",
    email_verified: !!data.email_verified
  };
}

module.exports = {
  verifyFirebaseIdToken,
  verifyGoogleIdToken,
  verifyGoogleAccessToken
};
