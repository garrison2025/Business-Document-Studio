import test from "node:test";
import assert from "node:assert/strict";
import {deflateSync,crc32} from "node:zlib";
import {BRAND_LIMIT,BRAND_BYTES,companyBrand,mergeBrands,parseBrands,serializeBrands,checkBrandPixels} from "../src/core/company-brand-profiles.mjs";
import {parseDocumentBackup} from "../src/core/document-backup.mjs";
function chunk(name,data){const b=Buffer.alloc(data.length+12);b.writeUInt32BE(data.length);b.write(name,4);data.copy(b,8);b.writeUInt32BE(crc32(b.subarray(4,8+data.length)),8+data.length);return b;}
function coded(stream){const h=Buffer.from([0,0,0,1,0,0,0,1,8,6,0,0,0]);return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",h),chunk("IDAT",stream),chunk("IEND",Buffer.alloc(0))]).toString("base64");}
function logo(rgb){return coded(deflateSync(Buffer.from([0,...rgb,255])));}
const alpha=companyBrand("Alpha Company",logo([255,0,0])),beta=companyBrand("Beta Company",logo([0,0,255]));
test("company assets serialize only names and canonical logos, and ordinary backup rejects fully",()=>{
 const raw=serializeBrands([beta,alpha]);
 assert.deepEqual(parseBrands(raw),[alpha,beta]);assert.equal(raw,serializeBrands([alpha,beta]));
 assert.throws(()=>parseDocumentBackup(raw,"2026-12-17"),/Unsupported document backup/);
 assert.throws(()=>parseBrands(JSON.stringify({type:"bds-document-library",schemaVersion:1,documents:[],invoices:[]})),/Invalid company logo backup fields/);
});
test("same normalized name rejects across pack and existing target without dropping unrelated profiles",()=>{
 const collision=companyBrand(" ＡＬＰＨＡ Company ",beta.logo);
 assert.equal(collision.key,alpha.key);assert.throws(()=>serializeBrands([alpha,collision,beta]),/Duplicate/);
 assert.throws(()=>mergeBrands([alpha],[beta,collision]),/No logo profiles were imported/);
 assert.deepEqual(parseBrands(mergeBrands([alpha],[beta])),[alpha,beta]);
});
test("company brand export rejects wrong association/unsafe fields/corrupt image and bounds payload",()=>{
 const valid=JSON.parse(serializeBrands([alpha]));
 const candidates=[
  [{...valid,schemaVersion:2},/version 1/],
  [{...valid,profiles:[{...alpha,key:beta.key}]},/mismatched/],
  [{...valid,profiles:[{...alpha,logo:"AAAA"}]},/PNG logo/],
  [{...valid,profiles:[{...alpha,kind:"customer"}]},/Invalid company logo backup fields/],
  [{...valid,profiles:[{...alpha,name:"bad\u202e title"}]},/visible company name/],
  [{...valid,profiles:[{...alpha,name:"\u0000name"}]},/visible company name/],
  [{...valid,profiles:Array(BRAND_LIMIT+1).fill(alpha)},/Keep at most/]
 ];
 for(const [candidate,expected] of candidates)assert.throws(()=>parseBrands(JSON.stringify(candidate)),expected);
 assert.throws(()=>parseBrands("["+" ".repeat(BRAND_BYTES)+"]"),/exceeds 4 MB/);
 assert.throws(()=>parseBrands("{broken"),/not a readable/);
 assert.throws(()=>companyBrand("Missing logo"),/Add a company logo/);
});

test("inspect imported pixels before platform image decode, bounded to declared scanlines",async()=>{
 assert.equal((await checkBrandPixels(alpha.logo)).width,1);
 const stream=deflateSync(Buffer.from([0,42,42,42,255])),badHeader=Buffer.from(stream);
 badHeader[0]=0;
 await assert.rejects(checkBrandPixels(coded(badHeader)),/compression header/);
 for(const [rows,message] of [
  [[0,1,2,3,255,0,4,5,6,255],/exceeds the declared scanline size/],
  [[5,1,2,3,255],/scanline filter/],
  [[0,1,2,3],/length or checksum/]
 ])await assert.rejects(checkBrandPixels(coded(deflateSync(Buffer.from(rows)))),message);
});
