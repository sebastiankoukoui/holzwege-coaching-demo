/* One floating explanation in the top layer: no title tooltip and no layout shift. */
(()=>{
 'use strict';let active=null,bubble=null,timer=null,clicked=null;
 function hide(){clearTimeout(timer);active?.removeAttribute('aria-describedby');active=null;clicked=null;if(bubble?.matches(':popover-open'))bubble.hidePopover();}
 function position(){
  if(!active?.isConnected)return hide();const r=active.getBoundingClientRect();
  bubble.style.left=Math.max(12,Math.min(r.left,innerWidth-bubble.offsetWidth-12))+'px';
  bubble.style.top=Math.max(12,r.bottom+bubble.offsetHeight+10>innerHeight?r.top-bubble.offsetHeight-10:r.bottom+10)+'px';
 }
 function show(button){
  clearTimeout(timer);if(!button.isConnected)return;
  active?.removeAttribute('aria-describedby');active=button;
  if(!bubble){bubble=document.createElement('div');bubble.id='pv-origin-tooltip';bubble.className='pv-origin-tip pv-floating-tip';bubble.setAttribute('role','tooltip');bubble.setAttribute('popover','manual');document.body.append(bubble);}
  bubble.innerHTML='<strong></strong><p></p>';bubble.firstElementChild.textContent='Holzherkunft: '+button.dataset.originLabel;bubble.lastElementChild.textContent=button.dataset.originExplanation;
  button.setAttribute('aria-describedby',bubble.id);if(!bubble.matches(':popover-open'))bubble.showPopover();position();
 }
 document.addEventListener('pointerover',e=>{const b=e.target.closest?.('.pv-origin');if(!b||b.contains(e.relatedTarget))return;clearTimeout(timer);timer=setTimeout(()=>show(b),250);});
 document.addEventListener('pointerout',e=>{const b=e.target.closest?.('.pv-origin');if(b&&!b.contains(e.relatedTarget)&&document.activeElement!==b)hide();});
 document.addEventListener('focusin',e=>{if(e.target.matches('.pv-origin'))show(e.target);});
 document.addEventListener('focusout',e=>{if(e.target===active)hide();});
 document.addEventListener('click',e=>{const b=e.target.closest?.('.pv-origin');if(!b){hide();return;}if(clicked===b){hide();return;}show(b);clicked=b;});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')hide();});
 document.addEventListener('scroll',()=>{if(active&&document.activeElement===active)position();else hide();},true);window.addEventListener('resize',hide);
})();
