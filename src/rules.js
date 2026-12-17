export const GENDERS = ["male", "female"];

export function oppositeGender(gender) {
  if (gender === "male") return "female";
  if (gender === "female") return "male";
  return null;
}

const LINK_PATTERN = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|co|me|app|dev|xyz|info|site|online|link|gg|tv|bd|in|pk|uk|us)\b|\b\S+@\S+\.\S+\b)/i;

export function hasLink(text) {
  return LINK_PATTERN.test(String(text || ""));
}

export function cleanMessage(text) {
  const value = String(text || "").trim().slice(0, 500);
  if (!value) return { ok: false, reason: "empty" };
  if (hasLink(value)) return { ok: false, reason: "links are not allowed" };
  return { ok: true, value };
}

export function pickMatch(waiting, person, allowSameGender = false) {
  const wanted = oppositeGender(person.gender);
  if (!wanted) return null;
  const sameCountry = waiting.find(
    (item) => item.gender === wanted && item.country === person.country && item.id !== person.id,
  );
  if (sameCountry) return sameCountry;
  const opposite = waiting.find((item) => item.gender === wanted && item.id !== person.id);
  if (opposite) return opposite;
  if (!allowSameGender) return null;
  const sameCountryAny = waiting.find(
    (item) => item.country === person.country && item.id !== person.id,
  );
  if (sameCountryAny) return sameCountryAny;
  return waiting.find((item) => item.id !== person.id) || null;
}
