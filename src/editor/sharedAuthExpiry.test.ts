// Run: npx tsx src/editor/sharedAuthExpiry.test.ts
import assert from "node:assert/strict";
import { isExpiredTokenReply } from "./sharedAuthExpiry";

const storage = JSON.stringify({ statusCode: "403", error: "Unauthorized", message: '"exp" claim timestamp check failed' });
assert.equal(isExpiredTokenReply(400, storage), true);
assert.equal(isExpiredTokenReply(403, storage), true);
assert.equal(isExpiredTokenReply(401, ""), true);
assert.equal(isExpiredTokenReply(400, '{"message":"Bad Request"}'), false);
assert.equal(isExpiredTokenReply(409, storage), false);
console.log("sharedAuth expiry: ok");