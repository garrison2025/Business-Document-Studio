import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deflateSync,crc32} from 'node:zlib';
import {logoData,encodeCanvasLogo} from '../src/core/document-logo.mjs';
const sign=Buffer.from([137,80,78,71,13,10,26,10]),iend=chunk('IEND');
function chunk(type,payload=[],bad=false){
 const d=Buffer.from(payload),bytes=Buffer.alloc(d.length+12);
 bytes.writeUInt32BE(d.length);bytes.write(type,4);d.copy(bytes,8);
 bytes.writeUInt32BE((crc32(bytes.subarray(4,8+d.length))^(bad?1:0))>>>0,8+d.length);return bytes;
}
function image({before=[],after=[],trailing=[],color=6,width=1,badIdat=false}={}){
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(width);ihdr.writeUInt32BE(1,4);ihdr[8]=8;ihdr[9]=color;
 const samples=color===6?[0,35,108,179,115]:[0,35,108,179];
 return Buffer.concat([sign,chunk('IHDR',ihdr),...before,chunk('IDAT',deflateSync(Buffer.from(samples)),badIdat),...after,iend,...trailing]).toString('base64');
}
function canvas(value){return {toDataURL(type){assert.equal(type,'image/png');return 'data:image/png;base64,'+value}}}
const ie=chunk('sBIT',[8,8,8,8]),sRGB=chunk('sRGB',[0]);
test('trusted WebKit-style RGBA canvas output loses only redundant sBIT and default sRGB; raw marked backup remains rejected',()=>{
 const raw=image({before:[ie,sRGB]}),canonical=image();
 assert.throws(()=>logoData(raw),/Unsupported PNG logo metadata/);
 assert.equal(encodeCanvasLogo(canvas(raw)),canonical);
 assert.equal(encodeCanvasLogo(canvas(canonical)),canonical);
 assert.throws(()=>logoData(image({before:[sRGB]})),/Unsupported PNG logo metadata/);
 assert.throws(()=>encodeCanvasLogo(canvas(image({before:[sRGB]}))),/Unsupported PNG logo metadata/);
 assert.deepEqual([...logoData(canonical).bytes],Array.from(Buffer.from(canonical,'base64')));
});
test('fully significant 8-bit RGB uses exactly three channel bytes',()=>{
 const marker=chunk('sBIT',[8,8,8]),raw=image({before:[marker],color:2}),out=image({color:2});
 assert.equal(encodeCanvasLogo(canvas(raw)),out);
 assert.throws(()=>encodeCanvasLogo(canvas(image({before:[ie],color:2}))),/Unsupported PNG logo metadata/);
});
test('reject malformed, nonredundant, repeated, misplaced, or non-canvas PNG metadata',()=>{
 for(const marker of [
  chunk('sBIT',[8,8,8]),chunk('sBIT',[8,8,8,0]),chunk('sBIT',[9,8,8,8]),chunk('sBIT',[8,8,6,8])])
  assert.throws(()=>encodeCanvasLogo(canvas(image({before:[marker]}))),/Unsupported PNG logo metadata/);
 for(const opts of [{before:[ie,ie]},{after:[ie]},{before:[ie,chunk('iTXt',[1,2])]},{before:[ie,sRGB,sRGB]},{before:[ie,chunk('sRGB',[1])]},{after:[sRGB],before:[ie]}])
  assert.throws(()=>encodeCanvasLogo(canvas(image(opts))),/Unsupported PNG logo metadata/);
 assert.throws(()=>encodeCanvasLogo(canvas(image({trailing:[ie]}))),/Invalid PNG logo structure/);
 assert.throws(()=>encodeCanvasLogo(canvas(image({before:[chunk('sBIT',[8,8,8,8],true)]}))),/Damaged PNG logo/);
 assert.throws(()=>encodeCanvasLogo(canvas(image({before:[ie],badIdat:true}))),/Damaged PNG logo/);
 assert.throws(()=>encodeCanvasLogo(canvas(image({before:[ie,chunk('sRGB',[0],true)]}))),/Damaged PNG logo/);
});
test('retain strict body, prefix, dimensions, size and truncation validation',()=>{
 assert.throws(()=>encodeCanvasLogo({toDataURL:()=> 'data:text/plain;base64,AAAA'}),/did not produce a PNG/);
 for(const [raw,error] of [[image({before:[ie],width:321}),/Invalid logo dimensions/],['A'.repeat(196612),/Invalid PNG logo/],[image({before:[ie]}).slice(0,-4),/Invalid PNG logo structure/]])
  assert.throws(()=>encodeCanvasLogo(canvas(raw)),error);
});
