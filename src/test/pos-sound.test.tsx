import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {createPosSoundPlayer} from '@/lib/pos-sound';
import {usePosSound} from '@/hooks/usePosSound';
const audio={created:0,resumed:0,started:[] as number[],closed:0,frequencies:[] as number[]};
class Context {
 state:AudioContextState='suspended';currentTime=10;destination={};
 constructor(){audio.created++;}
 async resume(){audio.resumed++;this.state='running';}
 async close(){audio.closed++;this.state='closed';}
 createOscillator(){return {type:'sine',frequency:{setValueAtTime:(frequency:number)=>audio.frequencies.push(frequency)},connect:vi.fn(),disconnect:vi.fn(),start:(at:number)=>audio.started.push(at),stop:vi.fn(),onended:null};}
 createGain(){return {gain:{setValueAtTime:vi.fn(),linearRampToValueAtTime:vi.fn(),exponentialRampToValueAtTime:vi.fn()},connect:vi.fn(),disconnect:vi.fn()};}
}
beforeEach(()=>{audio.created=0;audio.resumed=0;audio.started=[];audio.closed=0;audio.frequencies=[];localStorage.removeItem('afyadawa:pos-sounds:v1');vi.stubGlobal('AudioContext',Context);});
afterEach(()=>{cleanup();vi.unstubAllGlobals();localStorage.removeItem('afyadawa:pos-sounds:v1');});
it('waits for browser audio to resume before scheduling short audible feedback',async()=>{
 const player=createPosSoundPlayer();expect(audio.created).toBe(0);
 expect(await player.play('add')).toBe(true);expect(audio.resumed).toBe(1);expect(audio.frequencies).toEqual([1046]);expect(audio.started).toEqual([10]);player.close();
});
it('unlocks audio on the initial charge gesture and reuses it for later checkout confirmation',async()=>{
 const player=createPosSoundPlayer();expect(await player.prepare()).toBe(true);expect(audio.started).toEqual([]);
 await Promise.resolve();await player.play('success');expect(audio.created).toBe(1);expect(audio.frequencies).toEqual([784,1046,1318]);expect(audio.started[2]).toBeGreaterThan(audio.started[0]!);player.close();
});
it('keeps pending confirmations distinct from confirmed sales and errors',async()=>{
 const player=createPosSoundPlayer();await player.play('pending');expect(audio.frequencies).toEqual([659,523]);audio.frequencies=[];await player.play('error');expect(audio.frequencies).toEqual([220,180]);player.close();
});
it('fails quietly when audio is unsupported or blocked',async()=>{
 vi.stubGlobal('AudioContext',undefined);const player=createPosSoundPlayer();expect(await player.play('test')).toBe(false);
 vi.stubGlobal('AudioContext',class extends Context {override async resume(){throw new Error('Audio blocked');}});expect(await player.play('test')).toBe(false);expect(audio.started).toEqual([]);player.close();
});
function Controls(){const sounds=usePosSound();return <><button onClick={sounds.toggle}>{sounds.enabled?'Mute':'Enable'}</button><button onClick={()=>void sounds.play('add')}>Add</button><button onClick={()=>void sounds.test()}>Test</button></>;}
it('remembers mute, creates no audio while muted, and unlocks it when the user enables sound',async()=>{
 localStorage.setItem('afyadawa:pos-sounds:v1','off');const view=render(<Controls/>);fireEvent.click(screen.getByRole('button',{name:'Add'}));expect(audio.created).toBe(0);
 fireEvent.click(screen.getByRole('button',{name:'Enable'}));await waitFor(()=>expect(audio.started).toHaveLength(2));expect(localStorage.getItem('afyadawa:pos-sounds:v1')).toBe('on');
 fireEvent.click(screen.getByRole('button',{name:'Mute'}));expect(audio.closed).toBe(1);await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Add'})));expect(audio.created).toBe(1);
 view.unmount();render(<Controls/>);expect(screen.getByRole('button',{name:'Enable'})).toBeInTheDocument();
});

it('uses the supplied product and charge MP3 buffers for their exact POS events',async()=>{
 const starts:{buffer:unknown;at:number}[]=[];
 class FileContext extends Context {
  async decodeAudioData(bytes:ArrayBuffer){return {duration:0.5,marker:new Uint8Array(bytes)[0]};}
  createBufferSource(){const source={buffer:null as unknown,connect:vi.fn(),disconnect:vi.fn(),onended:null,start:(at:number)=>starts.push({buffer:source.buffer,at})};return source;}
 }
 const fetch=vi.fn(async(path:string)=>({ok:true,arrayBuffer:async()=>new Uint8Array([path.includes('product-to-cart')?1:2]).buffer}));
 vi.stubGlobal('AudioContext',FileContext);vi.stubGlobal('fetch',fetch);
 const player=createPosSoundPlayer();await player.prepare();await player.play('add');await player.play('success');
 expect(starts.map(item=>item.buffer)).toEqual([{duration:0.5,marker:1},{duration:0.5,marker:2}]);expect(audio.frequencies).toEqual([]);
 expect(fetch).toHaveBeenCalledWith('/sounds/pos/product-to-cart.mp3',expect.anything());expect(fetch).toHaveBeenCalledWith('/sounds/pos/charge.mp3',expect.anything());expect(fetch).toHaveBeenCalledTimes(2);
 starts.length=0;await player.play('test');expect(starts).toHaveLength(2);expect(starts[1]!.at).toBeGreaterThan(starts[0]!.at);player.close();
});
