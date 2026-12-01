export const standardNorms = Object.freeze({foam:5,glue:5,tape:7,profile:3000,allowance:50,length:0,depth:0});
export const orderNorms = (state,id) => ({...standardNorms,...state.norms?.[id]});

export function sheetFormat(format) {
  if (format && typeof format==="object" && Number.isFinite(format.width) && format.width>0 &&
      Number.isFinite(format.length) && format.length>0 && typeof format.material==="string" && format.material.trim()) return format;
  if (["1500","2000"].includes(format)) return {width:Number(format),length:3000,material:"Сэндвич "+format+"×3000"};
  throw Error("Укажите размеры листа и материал");
}

export function cuttingCurrent(state,id) {
  return !!state.calculatedWindows?.[id] &&
    JSON.stringify(state.calculatedWindows[id])===JSON.stringify(state.windows[id]) &&
    Object.keys(standardNorms).every(key=>(state.calculatedNorms?.[id]??standardNorms)[key]===orderNorms(state,id)[key]);
}

export function catalogPurchase(state,item) {
  return Number(item[2]) * (100 - Number(state.supplierDiscounts?.find(row=>row[0]===item[0])?.[1] || 0)) / 100;
}
