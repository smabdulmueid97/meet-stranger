import test from "node:test";
import assert from "node:assert/strict";
import { cleanMessage, hasLink, oppositeGender, pickMatch } from "../src/rules.js";

test("opposite gender is fixed", () => {
  assert.equal(oppositeGender("male"), "female");
  assert.equal(oppositeGender("female"), "male");
  assert.equal(oppositeGender("other"), null);
});

test("links are blocked", () => {
  assert.equal(hasLink("visit https://example.com"), true);
  assert.equal(hasLink("visit www.example.com"), true);
  assert.equal(hasLink("mail me at a@example.com"), true);
  assert.equal(hasLink("hello from Dhaka"), false);
});

test("message limit is 500 characters", () => {
  const result = cleanMessage("a".repeat(600));
  assert.equal(result.ok, true);
  assert.equal(result.value.length, 500);
});

test("same country opposite gender wins first", () => {
  const waiting = [
    { id: "1", gender: "female", country: "India" },
    { id: "2", gender: "female", country: "Bangladesh" },
    { id: "3", gender: "male", country: "Bangladesh" },
  ];
  const match = pickMatch(waiting, { id: "9", gender: "male", country: "Bangladesh" });
  assert.equal(match.id, "2");
});

test("other country is used when no same country match waits", () => {
  const waiting = [{ id: "1", gender: "male", country: "Canada" }];
  const match = pickMatch(waiting, { id: "9", gender: "female", country: "Bangladesh" });
  assert.equal(match.id, "1");
});

test("same gender waits during opposite gender check", () => {
  const waiting = [{ id: "1", gender: "male", country: "Bangladesh" }];
  const match = pickMatch(waiting, { id: "9", gender: "male", country: "Bangladesh" });
  assert.equal(match, null);
});

test("same gender matches after opposite gender check fails", () => {
  const waiting = [{ id: "1", gender: "male", country: "Bangladesh" }];
  const match = pickMatch(waiting, { id: "9", gender: "male", country: "Bangladesh" }, true);
  assert.equal(match.id, "1");
});

test("opposite gender still wins in fallback check", () => {
  const waiting = [
    { id: "1", gender: "male", country: "Bangladesh" },
    { id: "2", gender: "female", country: "India" },
  ];
  const match = pickMatch(waiting, { id: "9", gender: "male", country: "Bangladesh" }, true);
  assert.equal(match.id, "2");
});
