// Chest coordinates for the five mouths. A copied, rounded position
// used to separate the Heart, socket and filament at hand distance.
export const CROWN_RITE={
  x:0,y:34,z:29,radius:1.32,
  strike:1.26,delay:.064,
} as const;

export const CROWN_VOICES=['erg','marrow','glass','high'] as const;
export const CROWN_CUTS=Array.from({length:5},(_,i)=>{
  const angle=i*Math.PI*2/5;
  return {
    angle,x:CROWN_RITE.x+CROWN_RITE.radius*Math.sin(angle),y:CROWN_RITE.y+CROWN_RITE.radius*Math.cos(angle),
    onset:CROWN_RITE.strike+((i+1)%5)*CROWN_RITE.delay,
  };
});
