// src/index.ts
import express, { Request, Response, NextFunction } from "express";
import { baseConfig, memoryConfig } from "./config.js";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { hashPassword } from "./auth.js";
import { createUser } from "./db/queries/users.js";
import { createChirp, getAllChirps, getChirpById } from "./db/queries/chirps.js";
import { middlewareLogResponses } from "./middleware/logResponses.js";
import { checkPasswordHash } from "./auth.js";
import { getUserByEmail } from "./db/queries/users.js";
import { users, chirps } from "./db/schema.js";
import { eq } from "drizzle-orm";
import * as bcrypt from "bcrypt";
import { makeJWT, validateJWT, getBearerToken, insertRefreshToken, getUserIdFromRefreshToken, revokeRefreshToken } from "./auth.js";
import chirpsRouter from "./routes/chirps.js";
import polkaRouter from "./routes/polka.js";


class HttpError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

class BadRequestError extends HttpError {
  constructor(message: string) {
    super(400, message);
  }
}

class UnauthorizedError extends HttpError {
  constructor(message: string) {
    super(401, message);
  }
}

class ForbiddenError extends HttpError {
  constructor(message: string) {
    super(403, message);
  }
}

class NotFoundError extends HttpError {
  constructor(message: string) {
    super(404, message);
  }
}


const migrationClient = postgres(baseConfig.db.url, { max: 1 });
//await migrate(drizzle(migrationClient), baseConfig.db.migrationConfig);

const client = postgres(baseConfig.db.url);
export const db = drizzle(client);

const app = express();
const PORT = parseInt(baseConfig.port, 10);

app.use(express.json());
app.use(middlewareLogResponses);

function middlewareMetricsInc(req: Request, res: Response, next: NextFunction) {
  memoryConfig.fileserverHits += 1;
  next();
}

app.use("/app", middlewareMetricsInc, express.static("./src/app"));

app.get("/api/healthz", (req: Request, res: Response) => {
  res.set("Content-Type", "text/plain; charset=utf-8");
  res.send("OK");
});

app.post("/admin/reset", async (req: Request, res: Response) => {
  try {
    memoryConfig.fileserverHits = 0;

    await db.delete(chirps);
    await db.delete(users);

    res.status(200).send("OK");
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Something went wrong on our end",
    });
  }
});

app.get("/admin/metrics", (req: Request, res: Response) => {
  res.set("Content-Type", "text/html; charset=utf-8");

  const html = `
<html>
  <body>
    <h1>Welcome, Chirpy Admin</h1>
    <p>Chirpy has been visited ${memoryConfig.fileserverHits} times!</p>
  </body>
</html>
  `;

  res.status(200).send(html);
});


// app.get("/api/chirps", async (req: Request, res: Response) => {
//   try {
//     const allChirps = await getAllChirps();

//     const response = allChirps.map(chirp => ({
//       id: chirp.id,
//       createdAt: chirp.createdAt.toISOString(),
//       updatedAt: chirp.updatedAt.toISOString(),
//       body: chirp.body,
//       userId: chirp.userId,
//     }));

//     res.status(200).json(response);
//   } catch (err) {
//     console.error(err);
//     res.status(500).send("Internal Server Error");
//   }
// });

app.post("/api/users", async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        error: "Email and password are required",
      });
    }

    const hashedPassword = await hashPassword(password);

    const newUser = await createUser({
      email,
      hashed_password: hashedPassword,
    });

    res.status(201).json({
      id: newUser.id,
      createdAt: newUser.createdAt.toISOString(),
      updatedAt: newUser.updatedAt.toISOString(),
      isChirpyRed: newUser.isChirpyRed,
      email: newUser.email,
    });
  } catch (err) {
    next(err);
  }
});

app.post("/api/chirps", async (req, res, next) => {
  try {
    const token = getBearerToken(req);

    let userId: string;
    try {
      userId = validateJWT(token, baseConfig.jwtSecret);
    } catch {
      return res.status(401).json({ error: "Invalid or expired token" });
    }

    const { body } = req.body;
    if (!body) {
      return res.status(400).json({ error: "body is required" });
    }

    const newChirp = await createChirp({ body, userId });

    res.status(201).json({
      id: newChirp.id,
      createdAt: newChirp.createdAt.toISOString(),
      updatedAt: newChirp.updatedAt.toISOString(),
      body: newChirp.body,
      userId: newChirp.userId,
    });

  } catch (err) {
    next(err);
  }
});



app.post("/api/validate_chirp", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { body } = req.body;

    if (!body || typeof body !== "string") {
      throw new BadRequestError("Invalid request body");
    }

    if (body.length > 140) {
      throw new BadRequestError("Chirp is too long. Max length is 140");
    }

    const bannedWords = ["kerfuffle", "sharbert", "fornax"];

    const words = body.split(" ");

    const cleanedWords = words.map(word => {
      const lower = word.toLowerCase();
      if (bannedWords.includes(lower)) {
        return "****";
      }
      return word;
    });

    const cleanedBody = cleanedWords.join(" ");

    return res.status(200).json({ cleanedBody });

  } catch (err) {
    next(err);
  }
});

// app.get("/api/chirps/:chirpId", async (req: Request, res: Response) => {
//   const chirpId = Array.isArray(req.params.chirpId)
//     ? req.params.chirpId[0]
//     : req.params.chirpId;

//   try {
//     const chirp = await getChirpById(chirpId);

//     if (!chirp) {
//       return res.status(404).json({ error: "Chirp not found" });
//     }

//     res.status(200).json({
//       id: chirp.id,
//       createdAt: chirp.createdAt.toISOString(),
//       updatedAt: chirp.updatedAt.toISOString(),
//       body: chirp.body,
//       userId: chirp.userId,
//     });
//   } catch (err) {
//     console.error(err);
//     res.status(500).send("Internal Server Error");
//   }
// });


app.post("/api/login", async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(401).json({ error: "incorrect email or password" });
  }

  const user = await getUserByEmail(email);
  if (!user) return res.status(401).json({ error: "incorrect email or password" });

  const isMatch = await checkPasswordHash(password, user.hashed_password);
  if (!isMatch) return res.status(401).json({ error: "incorrect email or password" });

  const accessToken = makeJWT(user.id, 3600, baseConfig.jwtSecret);

  const refreshTokenRecord = await insertRefreshToken(user.id, 60);

  res.status(200).json({
    id: user.id,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
     isChirpyRed: user.isChirpyRed,
    email: user.email,
    token: accessToken,
    refreshToken: refreshTokenRecord.token,
  });
});

app.post("/api/refresh", async (req, res) => {
  try {
    const token = getBearerToken(req); 
    const userId = await getUserIdFromRefreshToken(token);

    if (!userId) {
      return res.status(401).json({ error: "Invalid or expired refresh token" });
    }

    const newAccessToken = makeJWT(userId, 3600, baseConfig.jwtSecret);

    res.status(200).json({ token: newAccessToken });
  } catch (err) {
    console.error(err);
    res.status(401).json({ error: "Invalid or expired refresh token" });
  }
});

app.post("/api/revoke", async (req, res) => {
  try {
    const token = getBearerToken(req);
    await revokeRefreshToken(token);
    res.status(204).send(); 
  } catch (err) {
    console.error(err);
    res.status(401).json({ error: "Invalid refresh token" });
  }
});



app.put("/api/users", async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const token = authHeader.split(" ")[1];

    const userId = validateJWT(token, baseConfig.jwtSecret);
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: "Missing fields" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const updatedUsers = await db
      .update(users)
      .set({
        email,
        hashed_password: hashedPassword,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning();

    const updatedUser = updatedUsers[0];

    return res.status(200).json({
      id: updatedUser.id,
      email: updatedUser.email,
      createdAt: updatedUser.createdAt,
      updatedAt: updatedUser.updatedAt,
    });
  } catch (err) {
    return res.status(401).json({ error: "Unauthorized" });
  }
});

function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction
) {
  console.log(err);

  if (err instanceof HttpError) {
    return res.status(err.statusCode).json({
      error: err.message,
    });
  }

  return res.status(500).json({
    error: "Something went wrong on our end",
  });
}

app.use(errorHandler);
app.use("/api/chirps", chirpsRouter);
app.use("/api/polka", polkaRouter);


app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});