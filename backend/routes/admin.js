const express = require("express");
const { getUsers } = require("../lib/store");
const { authMiddleware, adminMiddleware, publicUser } = require("../lib/auth");

const router = express.Router();

router.get("/summary", authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const users = await getUsers();

    return res.json({
      admin: publicUser(req.user),
      stats: {
        totalUsers: users.length,
        verifiedEmails: users.filter((u) => u.verifiedEmail).length,
        admins: users.filter((u) => u.role === "admin").length
      },
      users: users.map(publicUser)
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to load admin summary" });
  }
});

module.exports = router;
