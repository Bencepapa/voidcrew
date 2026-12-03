// The store reports an expired access token as 401, or (storage) as 400/403 with a failed "exp" claim check.
export function isExpiredTokenReply(status: number, body: string) {
  return status === 401 || (status === 400 || status === 403) && body.includes("claim timestamp check failed");
}
