(() => {
  'use strict';
  const button=document.createElement('button');
  button.type='button';button.id='backToTop';button.className='back-to-top';button.title='Voltar ao topo';button.setAttribute('aria-label','Voltar ao topo da página');button.hidden=true;
  button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
  document.body.append(button);
  function update(){button.hidden=window.scrollY<500}
  button.addEventListener('click',()=>{window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})});
  window.addEventListener('scroll',update,{passive:true});update();
})();
