// Signs with Node's own HMAC, so that no test checks the engine's signatures against themselves.
import { createHmac } from "node:crypto";

export type Pair = readonly [name: string, value: string];

/** From the official JavaScript library's own tests, "sign function works". */
export const OFFICIAL = {
  secret: "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw",
  id: "msg_p5jXN8AQM9LWM0D4loKWxJek",
  timestamp: "1614265330",
  body: '{"test": 2432232314}',
  signature: "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=",
};

export const bytes = (text: string): Uint8Array => new Uint8Array(Buffer.from(text, "utf8"));
export const text = (value: Uint8Array): string => Buffer.from(value).toString("utf8");

export const decodedKey = (secret: string): Buffer => Buffer.from(secret.replace(/^whsec_/, ""), "base64");
export const textKey = (secret: string): Buffer => Buffer.from(secret, "utf8");

export const hmac = (key: Buffer, before: string, body: Uint8Array): Buffer => createHmac("sha256", key).update(before).update(body).digest();

export const standardSignature = (key: Buffer, id: string, timestamp: string, body: Uint8Array): string =>
  `v1,${hmac(key, `${id}.${timestamp}.`, body).toString("base64")}`;

export function standardHeaders(key: Buffer, body: Uint8Array, { id = OFFICIAL.id, timestamp = OFFICIAL.timestamp } = {}): Pair[] {
  return [
    ["webhook-id", id],
    ["webhook-timestamp", timestamp],
    ["webhook-signature", standardSignature(key, id, timestamp, body)],
  ];
}

export const stripeSignature = (key: Buffer, timestamp: string, body: Uint8Array): string => `v1=${hmac(key, `${timestamp}.`, body).toString("hex")}`;

export const stripeHeaders = (key: Buffer, body: Uint8Array, timestamp = OFFICIAL.timestamp): Pair[] => [
  ["Paylark-Signature", `t=${timestamp},${stripeSignature(key, timestamp, body)}`],
];
