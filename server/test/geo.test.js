import test from "node:test";
import assert from "node:assert/strict";
import { calculateDistanceKm, calculateEtaMinutes } from "../src/utils/geo.js";
test("distance between identical coordinates is zero",()=>assert.equal(calculateDistanceKm({lat:14.7,lng:120.9},{lat:14.7,lng:120.9}),0));
test("distance is symmetric",()=>{const a={lat:14.7,lng:120.9},b={lat:14.71,lng:120.92};assert.ok(Math.abs(calculateDistanceKm(a,b)-calculateDistanceKm(b,a))<1e-9);});
test("ETA rounds up to the next minute",()=>assert.equal(calculateEtaMinutes(1,60),1));
test("ETA rejects invalid speed",()=>assert.throws(()=>calculateEtaMinutes(3,0),RangeError));
