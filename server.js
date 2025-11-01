import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import authRoutes from "./routes/auth.js";
import emailRoutes from "./routes/emails.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    credentials: true,
  })
);

app.use(express.json());

app.use("/auth", authRoutes);
app.use("/emails", emailRoutes);

app.get("/", (req, res) => {
  res.json({ message: "Gmail Classifier API is running" });
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
