import express, { Request, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth.js"; 
import { db } from "../db/index.js";
import { chirps } from "../db/schema.js";
import { eq } from "drizzle-orm";

const router = express.Router();

router.get("/", async (req, res) => {
  const authorId = req.query.authorId as string | undefined;
  const sortOrder = (req.query.sort as string | undefined) || "asc"; 

  let chirpsList;

  if (authorId) {
    chirpsList = await db
      .select()
      .from(chirps)
      .where(eq(chirps.userId, authorId));
  } else {
    chirpsList = await db.select().from(chirps);
  }

  chirpsList.sort((a, b) => {
    if (sortOrder === "asc") {
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    } else {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
  });

  return res.status(200).json(chirpsList);
});

router.delete("/:chirpId", requireAuth, async (req: Request, res: Response) => {
  const chirpId = req.params.chirpId as string;
  const user = (req as AuthRequest).user;

  if (!user) return res.status(401).send("Unauthorized");

  try {
    const [chirpData] = await db
      .select()
      .from(chirps)
      .where(eq(chirps.id, chirpId))
      .limit(1);

    if (!chirpData) {
      return res.status(404).send("Not Found");
    }

    if (String(chirpData.userId) !== String(user.id)) {
      return res.status(403).send("Forbidden");
    }

    await db.delete(chirps).where(eq(chirps.id, chirpId)).execute();

    return res.sendStatus(204);
    
  } catch (err) {
    console.error("Delete error:", err);
    return res.status(500).send("Internal Server Error");
  }
});

export default router;
