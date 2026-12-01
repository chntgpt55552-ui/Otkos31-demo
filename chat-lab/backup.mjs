// Independent chat laboratory backup codec; no storage or network side effects.
export function validate(data) {
 const fail=m=>{throw new Error(m)};
 if(!data||typeof data!=="object"||data.schemaVersion!==1)fail("Unsupported schema");
 const s=data.state;
 if(!s||!Array.isArray(s.projects)||!Array.isArray(s.journal)||!Array.isArray(s.catalog))fail("Missing collections");
 const ids=new Set();
 for(const p of s.projects){if(!Number.isSafeInteger(p.id)||p.id<=0||ids.has(p.id)||typeof p.name!=="string"||!p.name.trim())fail("Invalid project");ids.add(p.id);}
 const parents=new Map(s.projects.map(p=>[p.id,p.parent]));
 for(const p of s.projects){const seen=new Set([p.id]);let n=p.parent;while(n!==0){if(!ids.has(n)||seen.has(n))fail("Invalid project tree");seen.add(n);n=parents.get(n);}}
 const tx=new Set();
 for(const a of s.journal){if(!Array.isArray(a)||a.length!==7||!Number.isSafeInteger(a[0])||a[0]<=0||tx.has(a[0])||!ids.has(a[1])||typeof a[2]!=="string"||!a[2].trim()||!["Доход","Материалы","Зарплата","Прочие расходы"].includes(a[3])||typeof a[5]!=="string"||!a[5].trim()||!numeric(a[4],true)||!numeric(a[6]))fail("Invalid transaction");tx.add(a[0]);}
 for(const a of s.catalog){if(!Array.isArray(a)||a.length!==5||typeof a[0]!=="string"||!a[0].trim()||typeof a[1]!=="string"||!a[1].trim()||!numeric(a[2])||!numeric(a[3])||!["Материал","Работа"].includes(a[4]))fail("Invalid catalog");}
 for(const key of ["windows","extended","modes","fees","taxes","days","formats"]){const m=s[key];if(!m||typeof m!=="object"||Array.isArray(m)||Object.keys(m).some(k=>!ids.has(Number(k))))fail("Invalid "+key);}
 for(const rows of Object.values(s.windows)){if(!Array.isArray(rows)||rows.some(a=>!Array.isArray(a)||a.length!==4||a.slice(0,3).some(x=>x!==""&&!numeric(x,true))||!numeric(a[3],true)||!Number.isSafeInteger(Number(a[3]))))fail("Invalid measurements");}
 for(const rows of Object.values(s.extended)){if(!Array.isArray(rows)||rows.some(a=>!Array.isArray(a)||a.length!==4||typeof a[0]!=="string"||!a[0].trim()||typeof a[1]!=="string"||!a[1].trim()||!numeric(a[2],true)||!numeric(a[3])))fail("Invalid quote");}
 for(const x of Object.values(s.modes))if(!["Простое","Расширенное"].includes(x))fail("Invalid quote mode");
 for(const x of Object.values(s.formats))if(!["1500","2000"].includes(x))fail("Invalid sheet format");
 for(const x of Object.values(s.fees))if(!numeric(x)||Number(x)>100)fail("Invalid fee");
 for(const x of Object.values(s.taxes))if(!numeric(x)||Number(x)>100)fail("Invalid tax");
 for(const x of Object.values(s.days))if(x!==""&&!numeric(x,true))fail("Invalid days");
 if(s.active!=null&&!ids.has(s.active))fail("Invalid active project");
 for(const key of ["cashEntries","recognitions"]){if(s[key]===undefined)continue;if(!Array.isArray(s[key]))fail("Invalid "+key);const seen=new Set();for(const a of s[key]){if(!a||!Number.isSafeInteger(a.id)||a.id<=0||seen.has(a.id)||!ids.has(a.project)||typeof a.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(a.date))fail("Invalid financial entry");seen.add(a.id);if(key==="cashEntries"){if(!["receipt","payment"].includes(a.kind)||!Number.isSafeInteger(a.cents)||a.cents<=0||typeof a.note!=="string"||!a.note.trim())fail("Invalid payment");}else if(![a.revenue,a.cost,a.fee,a.tax].every(x=>Number.isSafeInteger(x)&&x>=0))fail("Invalid recognition");}}
 const allocations=new Map();
 for(const a of s.cashEntries||[]){if(a.obligation==null)continue;const row=s.journal.find(x=>x[0]===a.obligation);if(a.kind!=="payment"||!row||row[1]!==a.project||row[3]==="Доход")fail("Invalid payment allocation");const paid=(allocations.get(row[0])||0)+a.cents;if(paid>Math.round(Number(row[4])*Number(row[6])*100))fail("Paid obligation cannot be reduced below payments");allocations.set(row[0],paid);}
 return data;
}
function numeric(x,positive=false){return (typeof x==="number"||typeof x==="string"&&x.trim()!=="")&&Number.isFinite(Number(x))&&(positive?Number(x)>0:Number(x)>=0);}
export function encode(state){const copy=JSON.parse(JSON.stringify(state));return JSON.stringify(validate({schemaVersion:1,state:copy}),null,2);}
export function decode(text){if(typeof text!=="string"||text.length>20000000)throw new Error("Invalid backup size");return validate(JSON.parse(text)).state;}
