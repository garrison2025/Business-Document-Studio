import test from "node:test";
import assert from "node:assert/strict";
import {safePdfText} from "../src/preview/pdf-fonts.mjs";

test("direct PDF distinguishes unsupported Unicode from supported normalized text",()=>{
 assert.throws(()=>safePdfText("测试・山田太郎"),{code:"PDF_UNSUPPORTED_TEXT"});
 assert.equal(safePdfText("Cafe\u0301\r\n€12.34"),"Café\n€12.34");
});
