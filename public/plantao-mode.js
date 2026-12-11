(() => {
  const permission = fetch('/api/session').then(response=>response.json()).catch(()=>({}));
  document.addEventListener('DOMContentLoaded',async()=>{const {user}=await permission;if(user&&!user.plantaoAccess){const nav=document.querySelector('.work-area-switch');if(nav)nav.style.display='none';}});
  const isPlantao = /^\/plantao\/?$/.test(location.pathname);
  document.documentElement.dataset.area = isPlantao ? 'plantao' : 'chamados';
  if (!isPlantao) {
    document.addEventListener('DOMContentLoaded', () => {
      document.querySelector('.area-calls').setAttribute('aria-current', 'page');
    });
    return;
  }
  const originalFetch = window.fetch.bind(window);
  window.fetch = (input, options) => {
    if (typeof input === 'string' && /^\/api\/(calls(?:\/order)?|call-links|date-filter)(?:\?|$)/.test(input)) input = input.replace('/api/', '/api/plantao/');
    return originalFetch(input, options);
  };
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelector('.area-plantao').setAttribute('aria-current', 'page');
    document.title = 'Plantão de TI · Chamados';
    document.querySelector('.intro .eyebrow').textContent = 'CONTROLE DE PLANTÃO';
    document.querySelector('.intro h1').innerHTML = 'Plantão <em>de TI</em>';
    document.querySelector('.intro h1 + p').textContent = 'Registre seus atendimentos de plantão. Eles ficam separados dos chamados comuns.';
    document.querySelector('.total-box small').textContent = 'atendimentos de plantão';
    document.querySelector('label[for="newDate"]').textContent = 'Data de início do plantão';
    document.getElementById('addRowButton').textContent = '+ Adicionar atendimento';
    document.querySelector('#emptyState b').textContent = 'Nenhum atendimento de plantão nesta visualização.';
    document.querySelector('#dayTemplate').content.querySelector('.eyebrow').textContent = 'PLANTÃO DO DIA';
  });
})();
