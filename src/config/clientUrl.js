export function getClientUrl() {
  if (!process.env.CLIENT_URL) {
    throw new Error("CLIENT_URL is not configured");
  }
  return process.env.CLIENT_URL.trim().replace(/\/+$/, "");
}
