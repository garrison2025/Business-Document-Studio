import {test} from "node:test";
import assert from "node:assert/strict";
import {describePage} from "../scripts/search-graph.mjs";

function render(path,body=""){
 const markup='<html lang="en"><head><title>Example &amp; sample</title><meta name="description" content="Test"></head><body><ol itemtype="https://schema.org/BreadcrumbList"></ol>'+body+'</body></html>';
 const {page}=describePage(markup,path);
 return JSON.parse(page.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1])["@graph"];
}
test("Only homepage defines the brand, public tools reference its ID",()=>{
 const [brand,home]=render("/");
 const [tool]=render("/credit-note/");
 assert.equal(brand.name,"Invoice Builder Kit");
 assert.equal(home.isPartOf["@id"],brand["@id"]);
 assert.equal(tool.isPartOf["@id"],brand["@id"]);
 assert.equal(tool.name,"Credit Memo & Credit Note Generator | Invoice Builder Kit");
 assert.equal(tool.url,"https://invoicebuilderkit.com/credit-note/");
});
test("Media uses unique local download links and excludes workspace records",()=>{
 const link='<a download href="/cash-receipt/form.pdf">Blank PDF</a>';
 const [tool]=render("/cash-receipt/",link+link+'<a download href="/workspace/private.xlsx">Backup</a><a href="/cash-receipt/sample.pdf">Open</a>');
 assert.deepEqual(tool.associatedMedia,[{"@type":"MediaObject",name:"Blank PDF",contentUrl:"https://invoicebuilderkit.com/cash-receipt/form.pdf",encodingFormat:"application/pdf"}]);
});
