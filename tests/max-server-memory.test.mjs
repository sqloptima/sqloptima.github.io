import assert from "node:assert/strict";
import test from "node:test";
import { estimateMaxServerMemory, osReserveGb } from "../lib/max-server-memory.ts";

test("64 GB reserves 11 GB and leaves 53 GB for one Enterprise instance", () => {
  assert.equal(osReserveGb(64), 11);
  const estimate = estimateMaxServerMemory({ ramGb: 64, sqlEdition: "enterprise" });
  assert.equal(estimate.maxServerMemoryMb, 53 * 1024);
  assert.equal(estimate.minServerMemoryMb, 0);
  assert.equal(estimate.editionCapped, false);
});

test("readable Always On holds back 12 percent and raises min server memory", () => {
  const estimate = estimateMaxServerMemory({ ramGb: 64, alwaysOnReadable: true });
  assert.equal(estimate.alwaysOnHeadroomGb, 6.4);
  assert.equal(estimate.maxServerMemoryMb, Math.round(46.64 * 1024));
  assert.equal(estimate.minServerMemoryMb, Math.round(estimate.maxServerMemoryMb / 2));
});

test("multiple instances split the pool evenly", () => {
  const estimate = estimateMaxServerMemory({ ramGb: 64, sqlInstances: 4 });
  assert.equal(estimate.maxServerMemoryMb, Math.round((53 / 4) * 1024));
  assert.equal(estimate.minServerMemoryMb, Math.round(estimate.maxServerMemoryMb / 2));
});

test("Standard clamps to the edition cap used by the calculator", () => {
  const through2022 = estimateMaxServerMemory({ ramGb: 512, sqlEdition: "standard" });
  assert.equal(through2022.maxServerMemoryMb, 128 * 1024);
  assert.equal(through2022.editionCapped, true);
  const sql2025 = estimateMaxServerMemory({ ramGb: 512, sqlEdition: "standard2025" });
  assert.equal(sql2025.maxServerMemoryMb, 256 * 1024);
});

test("a starved host still gets the 256 MB floor", () => {
  const estimate = estimateMaxServerMemory({ ramGb: 16, otherServicesGb: 20 });
  assert.equal(estimate.maxServerMemoryMb, 256);
});
