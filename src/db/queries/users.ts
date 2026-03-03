import { db } from "../index.js";
import { NewUser, users } from "../schema.js";
import { eq } from "drizzle-orm";

export async function createUser(user: {
  email: string;
  hashed_password: string;
}) {
  const result = await db
    .insert(users)
    .values({
      email: user.email,
      hashed_password: user.hashed_password,
    })
    .returning();

  return result[0];
}

export async function deleteAllUsers() {
  await db.delete(users);
}


export async function getUserByEmail(email: string) {
  const result = await db
    .select()
    .from(users)
    .where(eq(users.email, email));

  return result[0];
}