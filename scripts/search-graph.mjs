import assert from "node:assert/strict";
import {origin} from "./site-identity.mjs";
import {editCopy} from "./search-content.mjs";

const formats = {
 pdf:"application/pdf",
 docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
 xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
};
const plain=s=>s.replace(/<[^>]*>/g," ").replaceAll("&amp;","&").replaceAll("&#39;","'").replaceAll("&quot;",'"').replace(/\s+/g," ").trim();
export function describePage(html,path){
 const page=editCopy(html,path);
 const url=origin+path,siteId=origin+"/#website";
 const name=plain(page.match(/<title>(.*?)<\/title>/)[1]);
 const description=plain(page.match(/<meta name="description" content="([^"]+)"/)[1]);
 const inLanguage=page.match(/<html[^>]* lang="([^"]+)"/)[1];
 const data={"@type":"WebPage","@id":url+"#page",url,name,description,inLanguage,isPartOf:{"@id":siteId}};
 const graph=[data];
 if(path==="/")graph.unshift({"@type":"WebSite","@id":siteId,url,name:"Invoice Builder Kit",image:origin+"/ibk.png",inLanguage:["en","es-US"]});
 else assert.match(page,/itemtype="https:\/\/schema.org\/BreadcrumbList"/i);
 // Only describe files explicitly offered for download in the rendered HTML.
 const files=new Map();
 for(const [,attrs,label] of page.matchAll(/<a\b([^>]+)>([\s\S]*?)<\/a>/gi)){
  if(!/\sdownload(?:\s|=|$)/i.test(attrs))continue;
  const match=attrs.match(/href="(\/[^"]+\.(pdf|xlsx|docx))"/i);
  if(!match||!plain(label))continue;
  const [,href,ext]=match;
  if(!href.startsWith(path))continue;
  assert.ok(!href.startsWith("//")&&!href.startsWith("/workspace/")&&!href.includes(".."));
  files.set(href,{"@type":"MediaObject",name:plain(attrs.match(/aria-label="([^"]+)"/)?.[1]??label),contentUrl:origin+href,encodingFormat:formats[ext]});
 }
 if(files.size)data.associatedMedia=[...files.values()];
 const json=JSON.stringify({"@context":"https://schema.org","@graph":graph}).replaceAll("<","\\u003c");
 return {name,description,page:page.replace("</head>",()=>'<script type="application/ld+json">'+json+'</script></head>')};
}
