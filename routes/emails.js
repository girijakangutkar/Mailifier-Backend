import express from "express";
import { google } from "googleapis";
import OpenAI from "openai";
import { oauth2Client } from "../config/google.js";

const router = express.Router();

router.post("/fetch", async (req, res) => {
  try {
    const { accessToken, maxResults = 5 } = req.body;

    oauth2Client.setCredentials({ access_token: accessToken });
    const gmail = google.gmail({ version: "v1", auth: oauth2Client });

    // Fetch email list
    const response = await gmail.users.messages.list({
      userId: "me",
      maxResults: parseInt(maxResults),
    });

    const messages = response.data.messages || [];

    // Fetch full details for each email
    const emailPromises = messages.map(async (message) => {
      const emailData = await gmail.users.messages.get({
        userId: "me",
        id: message.id,
        format: "full",
      });

      const headers = emailData.data.payload.headers;
      const subject =
        headers.find((h) => h.name === "Subject")?.value || "No Subject";
      const from = headers.find((h) => h.name === "From")?.value || "Unknown";
      const date = headers.find((h) => h.name === "Date")?.value || "";

      // Get email body
      let body = "";
      if (emailData.data.payload.body.data) {
        body = Buffer.from(emailData.data.payload.body.data, "base64").toString(
          "utf-8"
        );
      } else if (emailData.data.payload.parts) {
        const textPart = emailData.data.payload.parts.find(
          (part) => part.mimeType === "text/plain"
        );
        if (textPart && textPart.body.data) {
          body = Buffer.from(textPart.body.data, "base64").toString("utf-8");
        }
      }

      // Truncate body for classification
      const truncatedBody = body.substring(0, 500);

      return {
        id: message.id,
        subject,
        from,
        date,
        snippet: emailData.data.snippet,
        body: truncatedBody,
      };
    });

    const emails = await Promise.all(emailPromises);
    res.json({ emails });
  } catch (error) {
    console.error("Error fetching emails:", error);
    res.status(500).json({ error: "Failed to fetch emails" });
  }
});

router.post("/classify", async (req, res) => {
  try {
    const { emails, openaiKey } = req.body;

    if (!openaiKey) {
      return res.status(400).json({ error: "OpenAI API key is required" });
    }

    const openai = new OpenAI({ apiKey: openaiKey });

    const batchSize = 5;
    const validCategories = [
      "Important",
      "Promotional",
      "Social",
      "Marketing",
      "Spam",
    ];

    const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const classifiedEmails = [];

    for (let i = 0; i < emails.length; i += batchSize) {
      const batch = emails.slice(i, i + batchSize);

      const results = await Promise.all(
        batch.map(async (email) => {
          try {
            const prompt = `You are an email classifier. Your task is to classify the following email into one of these categories: Important, Promotional, Social, Marketing, or Spam.

Return only one word — the category name — without any explanation or punctuation.

Subject: ${email.subject}
From: ${email.from}
Body: ${email.body}`;

            const completion = await openai.chat.completions.create({
              model: "gpt-4o",
              messages: [
                {
                  role: "system",
                  content:
                    "You are an email classifier. Respond with only one category: Important, Promotional, Social, Marketing, or Spam.",
                },
                {
                  role: "user",
                  content: prompt,
                },
              ],
              temperature: 0.3,
              max_tokens: 10,
            });

            const rawCategory = completion.choices[0].message.content.trim();
            const cleaned = rawCategory.replace(/[^a-zA-Z]/g, "").toLowerCase();
            const matched = validCategories.find(
              (c) => c.toLowerCase() === cleaned
            );

            console.log(
              `Email ID: ${email.id}, Raw category: "${rawCategory}"`
            );

            return {
              ...email,
              category: matched || "Unknown",
            };
          } catch (error) {
            console.error(`Error classifying email ${email.id}:`, error);
            return {
              ...email,
              category: "Unknown",
            };
          }
        })
      );

      classifiedEmails.push(...results);
      await delay(1000); // 1 second delay between batches
    }

    res.json({ emails: classifiedEmails });
  } catch (error) {
    console.error("Error classifying emails:", error);
    res.status(500).json({ error: "Failed to classify emails" });
  }
});

export default router;
