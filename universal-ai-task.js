'use strict';
// UA-01: isolated task assembly; no storage, network or ledger writes.
// Only explicitly selected, reviewed sections are transferred.
const SECTIONS=Object.freeze(['measurements','norms','cutting','purchasePrices','commercialPrices','finance','documents','importSchema']);
function assembleTask(sections,selected){
 if(!sections||typeof sections!=='object'||Array.isArray(sections)||!Array.isArray(selected))throw new Error('Invalid task selection');
 if(selected.some(k=>!SECTIONS.includes(k)))throw new Error('Unknown task section');
 const data={},missing=[];
 for(const k of SECTIONS){
  if(!selected.includes(k))continue;
  const value=Object.hasOwn(sections,k)?sections[k]:undefined;
  if(value===undefined||value===null){missing.push(k);continue;}
  // Caller must supply a reviewed, anonymized projection, not a raw order.
  data[k]=JSON.parse(JSON.stringify(value));
 }
 return {format:'otkos31-ai-task',version:1,sections:data,missing,requiresReview:true,instructions:'Return only a validated import-draft JSON. Do not execute commands or change orders, payments or ledger.'};
}
module.exports=Object.freeze({SECTIONS,assembleTask});
