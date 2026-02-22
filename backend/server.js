const express = require("express");
const cors = require("cors");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const { createTransporter, getSmtpConfig } = require("./config/mailer");
const { connectToMongo, ensureMongoIndexes } = require("./lib/db");
const { ensureAdminUserFromEnv } = require("./lib/store");

const authRoutes = require("./routes/auth");
const adminRoutes = require("./routes/admin");
const crowdRoutes = require("./routes/crowdRoutes");

const app = express();
const PORT = Number(process.env.PORT || 5000);

app.use(cors());
app.use(express.json());

app.get("/api/health", (req, res) => {
  res.json({ ok: true });
});

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/crowd", crowdRoutes);

async function verifySmtpOnStartup() {
  const cfg = getSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass || !cfg.from) {
    console.log("[SMTP] Skipped: set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM in backend/.env");
    return;
  }

  try {
    const transporter = createTransporter();
    await transporter.verify();
    console.log("[SMTP] Connected successfully. Email OTP is ready.");
  } catch (error) {
    console.error("[SMTP] Connection failed:", error.message);
  }
}

async function startServer() {
  try {
    await connectToMongo();
    await ensureMongoIndexes();
    console.log("[MongoDB] Connected successfully.");
    const adminSeed = await ensureAdminUserFromEnv();
    if (adminSeed.skipped) {
      console.log("[Admin] Skipped admin bootstrap: set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env");
    } else if (adminSeed.created) {
      console.log("[Admin] Created admin user.");
    } else {
      console.log("[Admin] Updated admin credentials.");
    }

    let hasVerifiedSmtp = false;
    const startListening = (port) => {
      const server = app.listen(port, () => {
        console.log(`Backend server running on http://localhost:${port}`);
        if (!hasVerifiedSmtp) {
          hasVerifiedSmtp = true;
          verifySmtpOnStartup();
        }
      });

      server.on("error", (error) => {
        if (error.code === "EADDRINUSE") {
          const nextPort = port + 1;
          console.warn(`[Server] Port ${port} is in use. Retrying on ${nextPort}...`);
          startListening(nextPort);
          return;
        }
        console.error("[Server] Failed to start:", error.message);
        process.exit(1);
      });
    };

    startListening(PORT);
  } catch (error) {
    console.error("[MongoDB] Startup failed:", error.message);
    process.exit(1);
  }
}

startServer();

