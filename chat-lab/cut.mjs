// Guillotine packing tries three orientation rules and several deterministic sorting heuristics.
const epsilon = 1e-8;
const area = a => a.w * a.h;
const fits = (w, h, shelf) => w <= shelf.w + epsilon && h <= shelf.h + epsilon;

function orientations(part, mode) {
  const horizontal = [part.w, part.h];
  if (part.rotate === false || part.w === part.h || mode === "horizontal") return [horizontal];
  const vertical = [part.h, part.w];
  return mode === "vertical" ? [vertical] : [horizontal, vertical];
}

function compareTuple(a, b) {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

function pack(parts, blank, mode, policy) {
  const sheets = [];
  for (const part of parts) {
    let best;
    const directions = orientations(part, mode);
    for (let i = 0; i <= sheets.length; i++) {
      const shelves = i === sheets.length ? [blank] : sheets[i].free;
      for (let j = 0; j < shelves.length; j++) {
        const f = shelves[j];
        for (const [w,h] of directions) {
          if (!fits(w,h,f)) continue;
          const score = [
            i === sheets.length ? 1 : 0,
            policy === 0 ? area(f) - w*h : Math.min(f.w-w,f.h-h),
            Math.max(f.w-w,f.h-h), i, j
          ];
          if (!best || compareTuple(score,best.score) < 0) best = {i,j,f,w,h,score};
        }
      }
    }
    const {i,j,f,w,h} = best;
    if (i === sheets.length) sheets.push({parts:[], free:[blank], area:0});
    const sheet = sheets[i];
    sheet.parts.push({id:part.id,x:f.x,y:f.y,w,h});
    sheet.area += w*h;
    sheet.free.splice(j,1);
    const split = policy === 0 ? f.w-w>f.h-h : f.w-w<=f.h-h;
    const rest = [
      {x:f.x+w,y:f.y,w:f.w-w,h:split?f.h:h},
      {x:f.x,y:f.y+h,w:split?w:f.w,h:f.h-h}
    ];
    sheet.free.push(...rest.filter(a => a.w > epsilon && a.h > epsilon));
  }
  return sheets.sort((a,b) => b.area-a.area);
}

export function compareCuts(parts, W, H) {
  if (![W,H].every(n=>Number.isFinite(n) && n>0) || !Array.isArray(parts) || parts.length>10000) {
    throw Error("Недопустимый формат листа или число деталей");
  }
  const blank = {x:0,y:0,w:W,h:H};
  const ids = new Set();
  for (const p of parts) {
    if (!p || typeof p.id!=="string" || ids.has(p.id) || ![p.w,p.h].every(n=>Number.isFinite(n) && n>0)) {
      throw Error("Некорректная деталь раскроя");
    }
    ids.add(p.id);
    if (!orientations(p,"mixed").some(([w,h])=>fits(w,h,blank))) {
      throw Error("Деталь не помещается на лист: "+p.id);
    }
  }
  if (!parts.length) return {sheets:[],modes:{}};

  const modes = ["mixed","horizontal","vertical"].filter(mode =>
    parts.every(p=>orientations(p,mode).some(([w,h])=>fits(w,h,blank))));
  const sorts = [
    (a,b) => area(b)-area(a),
    (a,b) => Math.max(b.w,b.h)-Math.max(a.w,a.h),
    (a,b) => Math.min(b.w,b.h)-Math.min(a.w,a.h),
    (a,b) => b.w-a.w,
    (a,b) => b.h-a.h,
    (a,b) => (b.w+b.h)-(a.w+a.h) || area(a)-area(b)
  ];
  let best;
  let bestScore;
  const perMode={};
  for (const sort of sorts) {
    const ordered = [...parts].sort(sort);
    for (const mode of modes) {
      for (const policy of [0,1]) {
        const sheets = pack(ordered,blank,mode,policy);
        const last = sheets.at(-1);
        const largest = last.free.reduce((max,f) => Math.max(max,area(f)),0);
        const score = [sheets.length,Math.round(last.area*1e4),-Math.round(largest*1e4),
          sheets.reduce((fragments,sheet) => fragments+sheet.free.length,0)];
        if(!perMode[mode]||compareTuple(score,perMode[mode].score)<0){
          perMode[mode]={score,sheets:sheets.length,largest:Math.round(largest)};
        }
        if (!best || compareTuple(score,bestScore)<0) {
          best = sheets;
          bestScore = score;
        }
      }
    }
  }
  const result = best.map(({parts,free}) => ({parts,free}));
  validateCut(parts,result,W,H);
  return {sheets:result,modes:Object.fromEntries(Object.entries(perMode).map(([name,{sheets,largest}])=>[name,{sheets,largest}]))};
}

export function cut(parts,W,H) {
  return compareCuts(parts,W,H).sheets;
}

export function validateCut(parts, sheets, W, H) {
  const expected = new Map(parts.map(p=>[p.id,p]));
  const seen = new Set();
  for (const sheet of sheets) {
    for (const [i,a] of sheet.parts.entries()) {
      const p = expected.get(a.id);
      if (!p || seen.has(a.id) || ![a.x,a.y,a.w,a.h].every(Number.isFinite) ||
          a.x<0 || a.y<0 || !fits(a.x+a.w,a.y+a.h,{w:W,h:H}) ||
          !orientations(p,"mixed").some(([w,h])=>w===a.w && h===a.h)) {
        throw Error("Некорректное размещение детали");
      }
      seen.add(a.id);
      for (let j=0;j<i;j++) {
        const b = sheet.parts[j];
        if (a.x<b.x+b.w-epsilon && b.x<a.x+a.w-epsilon &&
            a.y<b.y+b.h-epsilon && b.y<a.y+a.h-epsilon) throw Error("Детали пересекаются");
      }
    }
  }
  if (seen.size!==parts.length) throw Error("На карте отсутствуют детали");
  return true;
}
