import { ObjectId } from "mongodb";
import { AppError } from "./AppError.js";

export function toObjectId(value, label = "ID") {
  if (typeof value !== "string" || !/^[0-9a-fA-F]{24}$/.test(value)) {
    throw new AppError(400, `Invalid ${label}`);
  }
  return new ObjectId(value);
}

function isHttpsUrl(value) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

// Each checker returns { value } on success or { error } on failure.
const checkers = {
  string(raw, rule) {
    if (typeof raw !== "string") return { error: "must be text" };
    const value = raw.trim();
    const min = rule.min ?? 0;
    if (value.length < min) {
      return { error: min === 1 ? "is required" : `must be at least ${min} characters` };
    }
    if (rule.max && value.length > rule.max) {
      return { error: `must be at most ${rule.max} characters` };
    }
    if (rule.pattern && value && !rule.pattern.test(value)) {
      return { error: rule.patternMessage || "has an invalid format" };
    }
    return { value };
  },
  number(raw, rule) {
    if (typeof raw !== "number" || !Number.isFinite(raw)) {
      return { error: "must be a number" };
    }
    if (rule.integer && !Number.isInteger(raw)) return { error: "must be a whole number" };
    if (rule.min !== undefined && raw < rule.min) return { error: `must be at least ${rule.min}` };
    if (rule.max !== undefined && raw > rule.max) return { error: `must be at most ${rule.max}` };
    return { value: raw };
  },
  boolean(raw) {
    return typeof raw === "boolean" ? { value: raw } : { error: "must be true or false" };
  },
  enum(raw, rule) {
    return rule.values.includes(raw)
      ? { value: raw }
      : { error: `must be one of: ${rule.values.join(", ")}` };
  },
  url(raw) {
    if (typeof raw !== "string" || raw.length > 2000 || !isHttpsUrl(raw)) {
      return { error: "must be a valid https link" };
    }
    return { value: raw };
  },
  urls(raw, rule) {
    if (!Array.isArray(raw)) return { error: "must be a list" };
    if (raw.length < (rule.min ?? 0)) return { error: `needs at least ${rule.min} item(s)` };
    if (raw.length > rule.max) return { error: `can have at most ${rule.max} items` };
    const valid = raw.every((item) => !checkers.url(item).error);
    return valid ? { value: raw } : { error: "contains an invalid link" };
  },
  objectId(raw) {
    return typeof raw === "string" && /^[0-9a-fA-F]{24}$/.test(raw)
      ? { value: new ObjectId(raw) }
      : { error: "is invalid" };
  },
};

/**
 * Validates a request body against a schema and returns only the known fields,
 * so callers can store the result without copying unexpected keys.
 * With { partial: true }, missing fields are skipped (used for updates).
 */
export function validateBody(body, schema, { partial = false } = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError(400, "Request data is required");
  }

  const data = {};
  const errors = {};

  for (const [field, rule] of Object.entries(schema)) {
    const raw = body[field];
    const label = rule.label || field;

    if (raw === undefined || raw === null) {
      if (!partial && !rule.optional) errors[field] = `${label} is required`;
      continue;
    }

    const { value, error } = checkers[rule.type](raw, rule);
    if (error) errors[field] = `${label} ${error}`;
    else data[field] = value;
  }

  const messages = Object.values(errors);
  if (messages.length) throw new AppError(400, messages[0], errors);
  if (partial && !Object.keys(data).length) {
    throw new AppError(400, "At least one field is required to update");
  }
  return data;
}
