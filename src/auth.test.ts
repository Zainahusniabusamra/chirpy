import { describe, it, expect, beforeAll } from "vitest";
import { makeJWT, validateJWT } from "./auth";

const secret = "my-super-secret";

describe("JWT Tests", () => {
  let token: string;
  const userID = "1234";

  it("should create a JWT", () => {
    token = makeJWT(userID, 60, secret);
    expect(typeof token).toBe("string");
  });

  it("should validate a valid JWT", () => {
    const id = validateJWT(token, secret);
    expect(id).toBe(userID);
  });

  it("should throw error for invalid JWT", () => {
    expect(() => validateJWT(token + "x", secret)).toThrow("Invalid or expired token");
  });

  it("should throw error for expired JWT", () => {
    const shortToken = makeJWT(userID, -10, secret); 
    expect(() => validateJWT(shortToken, secret)).toThrow("Invalid or expired token");
  });
});