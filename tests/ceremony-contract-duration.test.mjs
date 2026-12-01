import test from "node:test";
import assert from "node:assert/strict";
import { getServiceSpecs, normalizeServiceSpecs, servicesText, legacyServiceProjection, describeService } from "../lib/contracts/service-specs.mjs";
test("legacy planning duration is not exposed as ceremony duration", () => {
  const row = {formation:"Trio", instruments:"Voz, piano e violino", duration_min:60};
  const specs = getServiceSpecs(row);
  assert.equal(specs[0].duration_minutes,null);
  assert.equal(servicesText(specs),"Cerimônia: Trio · Voz, piano e violino");
  assert.equal(row.duration_min,60);
  assert.equal(legacyServiceProjection(specs).duration_min,60);
});
test("existing structured ceremony duration is suppressed without changing reception", () => {
  const input = [{kind:"primary",label:"Cerimônia",formation:"Trio",roles:["Voz","Piano"],duration_minutes:60},{kind:"reception",label:"Receptivo",formation:"Quarteto",roles:["Violino"],duration_minutes:120}];
  const specs = normalizeServiceSpecs(input);
  assert.equal(specs[0].duration_minutes,null);
  assert.equal(specs[1].duration_minutes,120);
  assert.match(servicesText(specs),/Receptivo: Quarteto · Violino · 2h/);
  assert.doesNotMatch(servicesText(specs),/Cerimônia:.*1h/);
  assert.equal(input[0].duration_minutes,60);
});
test("custom ceremony label has no duration; other timed services retain duration", () => {
  const specs=normalizeServiceSpecs([{kind:"other",label:"Cerimônia religiosa",duration_minutes:90},{kind:"other",label:"Coquetel",duration_minutes:45}]);
  assert.equal(specs[0].duration_minutes,null);
  assert.equal(specs[1].duration_minutes,45);
  assert.equal(describeService({label:"Cerimônia",roles:[],duration_minutes:60}),"");
});
