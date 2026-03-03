import { db } from "../index.js";
import { NewChirp, chirps } from "../schema.js";
import { eq } from "drizzle-orm";

export async function createChirp(chirp: NewChirp) {
  const [result] = await db
    .insert(chirps)
    .values(chirp)
    .returning();
  return result;
}

export async function getAllChirps() {
  return db.select().from(chirps).orderBy(chirps.createdAt); 
}

export async function getChirpById(id: string) {
  const chirp = await db
    .select()
    .from(chirps)
    .where(eq(chirps.id, id))
    .limit(1);

  return chirp[0] ?? null; 
}