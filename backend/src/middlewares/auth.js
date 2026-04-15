const jwt = require("jsonwebtoken");
const User = require("../models/user.model");

async function authenticateToken(req, res, next) {
    try {
        const authHeader = req.headers['authorization'];
        const token = authHeader && authHeader.split(' ')[1];

        if (!token) {
            return res.status(401).json({ error: true, message: "Access token required" });
        }

        const decoded = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);

        // 🔥 fetch full user
        const user = await User.findById(decoded.id);

        if (!user) {
            return res.status(401).json({ error: true, message: "User not found" });
        }

        req.user = user; // now includes role
        next();

    } catch (err) {
        return res.status(401).json({ error: true, message: "Invalid or expired token" });
    }
}

module.exports = { authenticateToken };