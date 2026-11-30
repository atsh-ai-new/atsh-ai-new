import test from 'node:test';
import assert from 'node:assert/strict';
import {homeSystemSlots,visibleHomeSystemSlots,homeSystemVisibility} from '../../src/lib/home-system-slots.ts';
const candidates=['market','avocato','eyadaty','taalm','madrsty','mkawel','emtsal','wnsh','commerce-engine'].map(slug=>({slug}));
test('legacy homepage retains two original slots and fills four additional published non-featured systems',()=>{
 const config={packageSystemSlugs:['market','avocato'],featuredSystemSlugs:['eyadaty']};
 assert.deepEqual(homeSystemSlots(config,candidates),['market','avocato','taalm','madrsty','mkawel','emtsal']);
 assert.deepEqual(visibleHomeSystemSlots(config,candidates),['market','avocato','taalm','madrsty','mkawel','emtsal']);
});
test('explicit six slots preserve ordering, empty slots, visibility and unique commerce entrance',()=>{
 const config={packageSystemSlugs:['market','taalm','commerce-engine','','mkawel','emtsal'],packageSystemVisibility:[true,false,true,true,true,true]};
 assert.deepEqual(homeSystemSlots(config,candidates),config.packageSystemSlugs);
 assert.deepEqual(visibleHomeSystemSlots(config,candidates),['market','mkawel','emtsal']);
 assert.equal(homeSystemVisibility(config).length,6);
});
