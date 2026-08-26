// backend/middleware/auth.js
// ENHANCEMENT: Returns JSON 401 for XHR/API requests instead of redirect
// This prevents a confusing 302 redirect when the frontend fetch() call
// expects a JSON response (e.g. after session expiry during admin panel use).

const requireAdmin = (req, res, next) => {
  if (req.session && req.session.isAdmin) return next();

  // Check if this is an API/XHR request — return JSON instead of redirect
  const isApiRequest = req.path.startsWith("/api/") || req.headers["accept"] === "application/json" || req.xhr;

  if (isApiRequest) {
    return res.status(401).json({ success: false, message: "Authentication required — please log in" });
  }

  // For page requests, redirect to login
  res.redirect("/admin/login");
};

module.exports = { requireAdmin };