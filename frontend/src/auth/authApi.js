const API_JSON_HEADERS = { "Content-Type": "application/json" };

async function apiFetch(url, options = {}, fallbackMessage = "Request failed") {
  try {
    return await fetch(url, options);
  } catch {
    throw new Error("Cannot connect to backend. Start backend server and try again.");
  }
}

async function parseResponse(res, fallbackMessage) {
  const raw = await res.text();
  const contentType = String(res.headers.get("content-type") || "").toLowerCase();
  let data = {};

  if (raw) {
    if (contentType.includes("application/json")) {
      try {
        data = JSON.parse(raw);
      } catch {
        throw new Error("Server returned invalid JSON response.");
      }
    } else {
      try {
        data = JSON.parse(raw);
      } catch {
        data = { message: raw };
      }
    }
  }

  if (!res.ok) {
    if ([502, 503, 504].includes(res.status)) {
      throw new Error("Backend service is unavailable. Make sure backend is running.");
    }
    throw new Error(data.message || data.error || fallbackMessage);
  }

  return data;
}

export async function sendVerification(method, value, purpose = "signup") {
  const res = await apiFetch("/api/auth/send-verification", {
    method: "POST",
    headers: API_JSON_HEADERS,
    body: JSON.stringify({ method, value, purpose })
  }, "Could not send verification code");
  return parseResponse(res, "Could not send verification code");
}

export async function verifyCode(method, value, code, purpose = "signup") {
  const res = await apiFetch("/api/auth/verify", {
    method: "POST",
    headers: API_JSON_HEADERS,
    body: JSON.stringify({ method, value, code, purpose })
  }, "Verification failed");
  return parseResponse(res, "Verification failed");
}

export async function signUp(payload) {
  const res = await apiFetch("/api/auth/signup", {
    method: "POST",
    headers: API_JSON_HEADERS,
    body: JSON.stringify(payload)
  }, "Signup failed");
  return parseResponse(res, "Signup failed");
}

export async function signIn(identifier, password, mode = "signin") {
  const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/signin";
  const res = await apiFetch(endpoint, {
    method: "POST",
    headers: API_JSON_HEADERS,
    body: JSON.stringify({ identifier, password })
  }, "Signin failed");
  return parseResponse(res, "Signin failed");
}

export async function signInWithGoogle(payload) {
  const res = await apiFetch("/api/auth/google", {
    method: "POST",
    headers: API_JSON_HEADERS,
    body: JSON.stringify(payload)
  }, "Google sign-in failed");
  return parseResponse(res, "Google sign-in failed");
}

export async function getAdminSummary(token) {
  const res = await apiFetch("/api/admin/summary", {
    headers: {
      Authorization: `Bearer ${token}`
    }
  }, "Admin fetch failed");
  return parseResponse(res, "Admin fetch failed");
}
