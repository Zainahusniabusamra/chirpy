import argon2 from "argon2";
import crypto from "crypto"; 
import jwt, { JwtPayload } from "jsonwebtoken";
import { Request } from "express";
import { db } from "./index.js"; 
import { refreshTokens } from "./db/schema.js";
import { eq } from "drizzle-orm"; 




export function getAPIKey(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader) return null;

  const parts = authHeader.split(" ");
  if (parts.length !== 2 || parts[0] !== "ApiKey") return null;

  return parts[1];
}
export function getBearerToken(req: Request): string {
  const authHeader = req.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new Error("Authorization header missing or malformed");
  }
  return authHeader.replace("Bearer ", "").trim();
}


export function makeJWT(userID: string, expiresIn: number, secret: string): string {
  const iat = Math.floor(Date.now() / 1000);
  const payload: Pick<JwtPayload, "iss" | "sub" | "iat" | "exp"> = {
    iss: "chirpy",
    sub: userID,
    iat,
    exp: iat + expiresIn,
  };
  return jwt.sign(payload, secret);
}


export function validateJWT(tokenString: string, secret: string): string {
  try {
    const decoded = jwt.verify(tokenString, secret) as JwtPayload;
    if (!decoded.sub) throw new Error("Token missing user ID");
    return decoded.sub;
  } catch (err) {
    throw new Error("Invalid or expired token");
  }
}


export async function hashPassword(password: string): Promise<string> {
  return await argon2.hash(password);
}


export async function checkPasswordHash(password: string, hash: string): Promise<boolean> {
  return await argon2.verify(hash, password);
}


export function makeRefreshToken(): string {
  return crypto.randomBytes(32).toString("hex"); 
}


export async function insertRefreshToken(
  userId: string,
  expiresInDays: number = 60
) {
  const token = makeRefreshToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + expiresInDays * 24 * 60 * 60 * 1000); 

  const newToken = await db.insert(refreshTokens).values({
    token,
    userId,
    expiresAt,
    revokedAt: null,
  }).returning();

  return newToken[0]; 
}


export async function getUserIdFromRefreshToken(token: string): Promise<string | null> {
  const record = await db.select().from(refreshTokens)
    .where(eq(refreshTokens.token, token))
    .limit(1);

  if (!record[0]) return null;

  const refreshToken = record[0];

  if (refreshToken.revokedAt !== null) return null; 
  if (refreshToken.expiresAt < new Date()) return null; 

  return refreshToken.userId;
}


export async function revokeRefreshToken(token: string) {
  const now = new Date();
  await db.update(refreshTokens)
    .set({
      revokedAt: now,
      updatedAt: now,
    })
    .where(eq(refreshTokens.token, token));
}