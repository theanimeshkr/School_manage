import jwt from "jsonwebtoken";
import { config } from "../config.js";

export type AccessClaims = {
  sub: string;
  sid: string;
  mid: string;
  role: string;
};

export function signAccessToken(claims: AccessClaims): string {
  return jwt.sign(claims, config.jwtAccessSecret, {
    expiresIn: config.jwtAccessTtl,
  } as jwt.SignOptions);
}

export function verifyAccessToken(token: string): AccessClaims {
  return jwt.verify(token, config.jwtAccessSecret) as AccessClaims;
}

export function signPickToken(userId: string): string {
  return jwt.sign({ sub: userId, purpose: "membership_pick" }, config.jwtAccessSecret, {
    expiresIn: "5m",
  });
}

export function verifyPickToken(token: string): string {
  const payload = jwt.verify(token, config.jwtAccessSecret) as {
    sub: string;
    purpose?: string;
  };
  if (payload.purpose !== "membership_pick") {
    throw new Error("invalid_pick");
  }
  return payload.sub;
}
