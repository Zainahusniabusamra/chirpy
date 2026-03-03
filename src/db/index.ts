import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.js";
import { baseConfig } from "../config.js";

export const db = drizzle(postgres(baseConfig.db.url), { schema });