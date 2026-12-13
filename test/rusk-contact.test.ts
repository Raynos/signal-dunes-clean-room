import { expect, it, vi } from 'vitest';
import { installAudioDirector } from '../src/audio/director';
import { renderRecipe } from '../src/audio/sfx';
import { Events } from '../src/core/events';
import { G } from '../src/core/g';

it('puts the release on the saddle and the landing sound and subtitle at contact',()=>{
  const saved={events:G.events,audio:G.audio,ui:G.ui};
  const events=new Events(),play=vi.fn(),caption=vi.fn();
  const high={x:183.37,y:-2.29,z:-2.86},low={x:183.42,y:-4.16,z:-3.62};
  try{
    Object.assign(G,{events,audio:{play},ui:{hud:{caption}}});
    installAudioDirector();
    events.emit('fx:spawn',{kind:'rusk_fall',...high});
    expect(play).toHaveBeenCalledWith('rusk_fall',expect.objectContaining(high));
    expect(caption).not.toHaveBeenCalled();
    expect(renderRecipe('rusk_fall',0)!.data).not.toEqual(renderRecipe('rusk_land',0)!.data);
    events.emit('fx:spawn',{kind:'rusk_land',...low});
    expect(play).toHaveBeenLastCalledWith('rusk_land',expect.objectContaining(low));
    expect(caption).toHaveBeenCalledExactlyOnceWith('Rusk hits the ground',expect.objectContaining(low),'danger');
  }finally{
    Object.assign(G,saved);
  }
});
