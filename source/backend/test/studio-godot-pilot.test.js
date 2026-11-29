import test from "node:test";
import assert from "node:assert/strict";
import {studioGodotPilotTitle,godotPilotEligible,layeredCancelSQL} from "../src/layered-worker.js";
import {characterDraftView} from "../src/character-studio.js";

test("Godot pilot title is exact and a temporary queued marker cannot escape the API view",()=>{
 const title="Special canary #A ";
 assert.equal(studioGodotPilotTitle({STUDIO_GODOT_PILOT_TITLE:title}),title);
 assert.equal(studioGodotPilotTitle({STUDIO_GODOT_PILOT_TITLE:"  "}),null);
 assert.equal(studioGodotPilotTitle({STUDIO_GODOT_PILOT_TITLE:"a".repeat(181)}),null);
 const plan={approved:false,_studioSaved:false,_studioTarget:null,_godotPilot:true,animation:{renderer:"layers-v1"}};
 assert.equal(characterDraftView({production_plan:plan}).production_plan._godotPilot,undefined);
 assert.equal(characterDraftView({production_plan:plan}).studioSaved,false);
 assert.match(layeredCancelSQL,/-'_godotPilot'/);
});
test("Godot pilot eligibility requires fresh, owner-reviewed, hidden no-target Layered draft",()=>{
 const owner={role:"owner",email:"owner@example.test"};
 const row={status:"reviewed",pilot_fresh:true,updated_by:owner.email,production_plan:{_studioSaved:false,animation:{renderer:"layers-v1"}}};
 assert.equal(godotPilotEligible(row,owner),true);
 for(const patch of [{status:"draft"},{pilot_fresh:false},{updated_by:"editor@example.test"},
   {production_plan:{...row.production_plan,_studioSaved:true}},
   {production_plan:{...row.production_plan,_studioTarget:{id:"original"}}},
   {production_plan:{...row.production_plan,_studioTarget:false}},
   {production_plan:{_studioSaved:false,animation:{renderer:"legacy"}}}]){
   assert.equal(godotPilotEligible({...row,...patch},owner),false);
 }
 assert.equal(godotPilotEligible(row,{...owner,role:"editor"}),false);
 assert.equal(godotPilotEligible(row,{...owner,email:undefined}),false);
});
