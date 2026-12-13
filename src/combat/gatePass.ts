// A committed path is a single curve down the Red Gate, whose long axis
// runs east/west. Both the rider and the warning measure the same bend.
export interface GatePass { tx:number; tz:number; bend:number }
export const GATE_HALF_WIDTH=1.31;

export function gateZ(sz:number,p:GatePass,k:number) {
  return sz+(p.tz-sz)*k+p.bend*Math.sin(k*Math.PI);
}

// At fixed X the lateral footprint of a constant-width line grows with
// its gradient. The drape spans this distance exactly at each sampled row.
export function gateWidth(sx:number,sz:number,p:GatePass,k:number) {
  const dz=p.tz-sz+p.bend*Math.PI*Math.cos(k*Math.PI);
  return Math.hypot(1,dz/(p.tx-sx));
}

export function insideGate(sx:number,sz:number,p:GatePass,x:number,z:number,r:number) {
  const k=(x-sx)/(p.tx-sx);
  if(k<0 || k>1)return false;
  return Math.abs(z-gateZ(sz,p,k)) < (GATE_HALF_WIDTH+r)*gateWidth(sx,sz,p,k);
}
