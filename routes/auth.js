import express from "express";
import { oauth2Client, SCOPES } from "../config/google.js";

const router = express.Router();

router.get("/google", (req, res) => {
  const authUrl = oauth2Client.generateAuthUrl({
    access_type: "offline",
    scope: SCOPES,
    prompt: "consent",
  });
  res.json({ url: authUrl });
});

router.get("/google/callback", async (req, res) => {
  const { code } = req.query;

  try {
    const { tokens } = await oauth2Client.getToken(code);

    // Redirect to frontend with tokens
    const redirectUrl = `${
      process.env.FRONTEND_URL
    }/dashboard?tokens=${encodeURIComponent(JSON.stringify(tokens))}`;
    res.redirect(redirectUrl);
  } catch (error) {
    console.error("Error getting tokens:", error);
    res.redirect(`${process.env.FRONTEND_URL}?error=auth_failed`);
  }
});

export default router;
