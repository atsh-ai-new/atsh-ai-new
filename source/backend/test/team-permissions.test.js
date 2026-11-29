import test from "node:test";
import assert from "node:assert/strict";
import { effectivePermissions, hasPermission, permissionKeys, updatePermissionOverrides } from "../src/team-permissions.js";

test("role defaults are least privilege", () => {
  const sales = effectivePermissions("sales", null);
  assert.equal(sales.customers, true);
  for (const key of permissionKeys.filter(k => k !== "customers")) assert.equal(sales[key], false);
  assert.equal(effectivePermissions("viewer", null).team, false);
});

test("individual grants and revocations override role defaults", () => {
  const changed = effectivePermissions("editor", { content: false, customers: true });
  assert.equal(changed.content, false);
  assert.equal(changed.customers, true);
  assert.equal(changed.assistant, true);
  assert.equal(hasPermission("editor", changed, "content"), false);
  assert.equal(hasPermission("editor", changed, "customers"), true);
});

test("owner access cannot be revoked by override", () => {
  const owner = effectivePermissions("owner", { team: false, settings: false });
  for (const key of permissionKeys) assert.equal(hasPermission("owner", owner, key), true);
});

test("unknown or malformed overrides cannot grant access", () => {
  assert.equal(effectivePermissions("viewer", { team: "true", __proto__: { team: true } }).team, false);
  assert.equal(effectivePermissions("viewer", ["team"]).team, false);
  assert.equal(hasPermission("viewer", null, "team"), false);
});

test("legacy content and assistant grants carry forward to Studio, but a new Studio grant stands alone",()=>{
 assert.equal(effectivePermissions("viewer",{content:true}).studio,true);
 assert.equal(effectivePermissions("viewer",{assistant:true}).studio,true);
 assert.equal(effectivePermissions("editor",{assistant:false,content:false}).studio,false);
 assert.equal(effectivePermissions("viewer",{studio:false,content:true,assistant:true}).studio,false);
 const isolated=effectivePermissions("viewer",{studio:true});
 for(const key of permissionKeys.filter(k=>k!=="studio")) assert.equal(isolated[key],false,key);
});

test("editing unrelated grants freezes the previous Studio decision, and a Studio toggle preserves existing overrides",()=>{
 const previous={content:true,assistant:false,customers:true};
 const publishingChanged=updatePermissionOverrides("viewer",previous,{content:false});
 assert.deepEqual(publishingChanged,{content:false,assistant:false,customers:true,studio:true});
 const disabled=updatePermissionOverrides("viewer",previous,{studio:false});
 assert.deepEqual(disabled,{...previous,studio:false});
 assert.equal(effectivePermissions("viewer",disabled).content,true);
 assert.equal(effectivePermissions("viewer",disabled).studio,false);
 assert.equal(effectivePermissions("viewer",updatePermissionOverrides("viewer",null,{content:true})).studio,false);
 assert.deepEqual(updatePermissionOverrides("viewer",{team:true},{}),{team:true});
 assert.deepEqual(updatePermissionOverrides("editor",null,undefined,"viewer"),{studio:true});
});
