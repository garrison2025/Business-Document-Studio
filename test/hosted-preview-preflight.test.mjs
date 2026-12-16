import assert from "node:assert/strict";
import test from "node:test";
import {hostedOrigins} from "../scripts/hosted-preview-preflight.mjs";
const env={BDS_PUBLIC_PREVIEW_ORIGIN:"https://public.example.test",BDS_PRIVATE_PREVIEW_ORIGIN:"https://private.example.test"};
test("hosted preview requires distinct configured HTTPS origins",()=>{
 assert.equal(hostedOrigins({...env,BDS_PRIVATE_PREVIEW_ORIGIN:env.BDS_PRIVATE_PREVIEW_ORIGIN+"/"}).priv.origin,env.BDS_PRIVATE_PREVIEW_ORIGIN);
 for(const invalid of [undefined,"http://private.example.test","https://localhost","https://a.localhost","https://127.1","https://[::1]","https://10.0.0.1","https://private.example.test:4174","https://user:pass@private.example.test","https://private.example.test/?","https://private.example.test/#","https://private.example.test/path","https://PRIVATE.example.test.","https://PUBLIC.example.test:443/"]){
  assert.throws(()=>hostedOrigins({...env,BDS_PRIVATE_PREVIEW_ORIGIN:invalid}),assert.AssertionError, String(invalid));
 }
 assert.throws(()=>hostedOrigins({...env,BDS_PUBLIC_PREVIEW_ORIGIN:""}),assert.AssertionError);
});
