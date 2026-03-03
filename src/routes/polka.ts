// src/routes/polka.ts
import express, { Request, Response } from "express";
import { db } from "../db/index.js";
import { users } from "../db/schema.js";
import { eq } from "drizzle-orm";

const router = express.Router();

import { getAPIKey } from "../auth.js";
import { apiConfig } from "../config.js"; 

router.post("/webhooks", async (req: Request, res: Response) => {
  const apiKey = getAPIKey(req);
  if (apiKey !== apiConfig.POLKA_KEY) {
    return res.sendStatus(401); 
  }

  const { event, data } = req.body;

  if (event !== "user.upgraded") {
    return res.sendStatus(204);
  }

  const userId = data.userId;

  try {
    const result = await db
      .update(users)
      .set({ isChirpyRed: true })
      .where(eq(users.id, String(userId))) 
      .returning();

    if (result.length === 0) {
      return res.sendStatus(404);
    }

    return res.sendStatus(204);

  } catch (err) {
    console.error("DATABASE UPDATE ERROR:", err);
    return res.sendStatus(500);
  }
});


export default router;