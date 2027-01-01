"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {decode, geometry} = require("./mapfeatures.js");

test("vector geometry decodes a line and rejects a broken command", () => {
  const line = geometry(Uint8Array.from([9, 0, 0, 18, 20, 10, 20, 10]), 4096);
  assert.deepEqual(line[0].points, [[0,0],[10/4096,5/4096],[20/4096,10/4096]]);
  assert.throws(() => geometry(Uint8Array.from([10]),4096));
});

test("empty and malformed tiles are handled without injecting text", () => {
  assert.deepEqual(decode(Uint8Array.from([])), []);
  assert.throws(() => decode(Uint8Array.from([26, 5, 1])));
});
