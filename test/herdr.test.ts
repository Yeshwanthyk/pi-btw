import assert from "node:assert/strict";
import test from "node:test";
import { currentBtwExternalHost } from "../extensions/btw/index.ts";

test("BTW launches externally only inside a Herdr workspace", () => {
  assert.equal(
    currentBtwExternalHost({ HERDR_ENV: "1", HERDR_WORKSPACE_ID: "w17" }),
    "herdr",
  );
  assert.equal(currentBtwExternalHost({ HERDR_ENV: "1" }), undefined);
  assert.equal(
    currentBtwExternalHost({ HERDR_WORKSPACE_ID: "w17" }),
    undefined,
  );
  assert.equal(currentBtwExternalHost({}), undefined);
});
