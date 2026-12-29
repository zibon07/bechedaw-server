import { createRemoteJWKSet, errors, jwtVerify } from "jose";
import { getClientUrl } from "../config/clientUrl.js";
import { getUserByIdFromDB } from "../module/user/model.js";
import { AppError } from "../utils/AppError.js";
import { toObjectId } from "../utils/validate.js";

let JWKS;

function getJWKS() {
  JWKS ??= createRemoteJWKSet(new URL(`${getClientUrl()}/api/auth/jwks`));
  return JWKS;
}

// These mean the signing keys could not be loaded, not that the token is bad.
function isKeyServerError(error) {
  return (
    !(error instanceof errors.JOSEError) ||
    error instanceof errors.JWKSTimeout ||
    error.code === "ERR_JOSE_GENERIC"
  );
}

async function verifyJwt(token) {
  const clientUrl = getClientUrl();
  try {
    const { payload } = await jwtVerify(token, getJWKS(), {
      issuer: clientUrl,
      audience: clientUrl,
    });
    return payload;
  } catch (error) {
    if (isKeyServerError(error)) {
      console.error("Could not load JWT signing keys:", error.message);
      throw new AppError(503, "Could not verify your login right now. Please try again.");
    }
    throw new AppError(401, "Invalid or expired token");
  }
}

export async function verifyToken(req, _res, next) {
  const [scheme, token] = (req.headers.authorization || "").split(" ");
  if (scheme !== "Bearer" || !token) {
    throw new AppError(401, "Please log in to continue");
  }

  const payload = await verifyJwt(token);

  // Role and ban status come from the database rather than the token, so an
  // admin's decision takes effect immediately instead of when the token expires.
  const user = await getUserByIdFromDB(toObjectId(payload.sub, "user ID"));
  if (!user) throw new AppError(401, "This account no longer exists");
  if (user.isBanned) {
    throw new AppError(403, "Your account has been banned. Please contact support.");
  }

  req.user = user;
  next();
}
