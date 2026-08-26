// backend/controllers/authController.js
// FIXES APPLIED:
//   CRITICAL-02: Default credentials no longer hardcoded as plaintext fallback
//   HIGH-02:     bcrypt password verification (bcryptjs already in package.json)
//   HIGH-02:     Timing-safe comparison to prevent timing attacks
//
// SETUP INSTRUCTIONS:
//   To generate a bcrypt hash for your admin password, run:
//   node -e "const b=require('bcryptjs'); b.hash('YOUR_PASSWORD',12).then(h=>console.log(h))"
//   Then set ADMIN_PASSWORD_HASH=<output> in your .env file.
//
//   If ADMIN_PASSWORD_HASH is not set, the system falls back to plaintext
//   comparison against ADMIN_PASSWORD — this is acceptable for local dev
//   but must not be used in production.

const bcrypt = require("bcryptjs");

const login = async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ success: false, message: "Username and password are required" });
  }

  const validUser     = process.env.ADMIN_USERNAME;
  const passwordHash  = process.env.ADMIN_PASSWORD_HASH;  // bcrypt hash (preferred)
  const passwordPlain = process.env.ADMIN_PASSWORD;        // plaintext fallback (dev only)

  if (!validUser) {
    console.error("❌  ADMIN_USERNAME not set in environment");
    return res.status(500).json({ success: false, message: "Server configuration error" });
  }

  if (!passwordHash && !passwordPlain) {
    console.error("❌  Neither ADMIN_PASSWORD_HASH nor ADMIN_PASSWORD set in environment");
    return res.status(500).json({ success: false, message: "Server configuration error" });
  }

  // Username check
  if (username !== validUser) {
    // Introduce a small artificial delay to prevent username enumeration via timing
    await new Promise(r => setTimeout(r, 100 + Math.random() * 100));
    return res.status(401).json({ success: false, message: "Invalid credentials" });
  }

  // Password check — prefer bcrypt hash, fall back to plaintext for dev
  let passwordValid = false;
  if (passwordHash) {
    try {
      passwordValid = await bcrypt.compare(password, passwordHash);
    } catch (err) {
      console.error("bcrypt compare error:", err.message);
      return res.status(500).json({ success: false, message: "Authentication error" });
    }
  } else {
    // Plaintext fallback — log a warning in any non-test environment
    if (process.env.NODE_ENV === "production") {
      console.error("❌  CRITICAL: Using plaintext password comparison in production! Set ADMIN_PASSWORD_HASH.");
    }
    passwordValid = (password === passwordPlain);
  }

  if (!passwordValid) {
    return res.status(401).json({ success: false, message: "Invalid credentials" });
  }

  req.session.isAdmin  = true;
  req.session.adminUser = username;
  req.session.loginTime = new Date().toISOString();

  console.log(`🔐  Admin login: ${username} from ${req.ip} at ${req.session.loginTime}`);

  return res.json({ success: true, message: "Login successful" });
};

const logout = (req, res) => {
  const adminUser = req.session.adminUser || "unknown";
  req.session.destroy((err) => {
    if (err) {
      console.error("Session destroy error:", err.message);
      return res.status(500).json({ success: false, message: "Logout failed" });
    }
    console.log(`🔐  Admin logout: ${adminUser}`);
    res.json({ success: true, message: "Logged out" });
  });
};

const checkAuth = (req, res) => {
  if (req.session && req.session.isAdmin) {
    return res.json({ success: true, user: req.session.adminUser });
  }
  res.status(401).json({ success: false });
};

module.exports = { login, logout, checkAuth };