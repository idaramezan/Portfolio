import assert from "node:assert/strict";
import { fourthwallAvailability } from "../src/lib/fourthwall-availability.ts";

assert.equal(fourthwallAvailability({ inStock: true }), true);
assert.equal(fourthwallAvailability({ type: "UNLIMITED" }), true);
assert.equal(fourthwallAvailability({ inStock: false, type: "UNLIMITED" }), false);
assert.equal(fourthwallAvailability({ inStock: true }, "SOLD_OUT"), false);
assert.equal(fourthwallAvailability({ type: "UNLIMITED" }, undefined, "SOLD_OUT"), false);
assert.equal(fourthwallAvailability({ type: "LIMITED", quantity: 0 }), false);
assert.equal(fourthwallAvailability(undefined), undefined);
console.log("Fourthwall availability normalization passed.");
