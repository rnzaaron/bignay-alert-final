import test from "node:test";
import assert from "node:assert/strict";
import { requireCsrf } from "../src/middleware/csrf.js";
function response(){return {code:200,body:null,status(n){this.code=n;return this;},json(v){this.body=v;return this;}};}
test("safe methods do not require a CSRF token",()=>{const res=response();let called=false;requireCsrf({method:"GET",get:()=>undefined,session:{}},res,()=>called=true);assert.equal(called,true);});
test("matching session token permits a state-changing request",()=>{const token="a".repeat(64);const res=response();let called=false;requireCsrf({method:"POST",get:name=>name==="x-csrf-token"?token:undefined,session:{csrfToken:token}},res,()=>called=true);assert.equal(called,true);});
test("missing CSRF token is rejected",()=>{const res=response();let called=false;requireCsrf({method:"POST",get:()=>undefined,session:{}},res,()=>called=true);assert.equal(called,false);assert.equal(res.code,403);assert.equal(res.body.error.code,"CSRF_MISSING");});
