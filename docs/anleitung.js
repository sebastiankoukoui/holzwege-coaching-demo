function hwTutorial(host){
  host.innerHTML=document.getElementById('hw-tutorial-template').innerHTML;
  const film=host.querySelector('video'), play=host.querySelector('.hw-play');
  const controls=[...host.querySelectorAll('.hw-chapters button')];
  const error=host.querySelector('[data-tutor-error]');
  const mark=()=>{
    const active=controls.filter(b=>Number(b.dataset.at)<=film.currentTime+.03).pop();
    for(const b of controls){
      if(b===active)b.setAttribute('aria-current','step');
      else b.removeAttribute('aria-current');
    }
  };
  const fallback=()=>{film.controls=true;play.hidden=true;error.hidden=false;};
  function start(at){
    error.hidden=true;
    play.hidden=true;
    film.controls=true;
    if(at!==undefined)film.currentTime=at;
    film.play().catch(e=>{if(e.name!=='AbortError')fallback();});
  }
  film.controls=false; play.hidden=false;
  play.addEventListener('click',()=>{start();film.focus({preventScroll:true});});
  film.addEventListener('error',fallback);
  film.addEventListener('play',()=>{play.hidden=true;film.controls=true;});
  for(const ev of ['timeupdate','seeked'])film.addEventListener(ev,mark);
  film.addEventListener('ended',()=>{play.hidden=false;film.controls=false;});
  for(const b of controls)b.addEventListener('click',()=>start(Number(b.dataset.at)));
  mark();
}
