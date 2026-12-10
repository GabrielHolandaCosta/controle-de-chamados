(() => {
  const isPlantao = /^\/plantao\/?$/.test(location.pathname);
  document.documentElement.dataset.area = isPlantao ? 'plantao' : 'chamados';
  if (!isPlantao) {
    document.addEventListener('DOMContentLoaded', () => {
      document.querySelector('.area-calls').setAttribute('aria-current', 'page');
      const s = document.createElement('script'); s.src = '/plantao-export.js?v=3'; document.body.append(s);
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
    const dateInput = document.getElementById('newDate');
    const hint = document.createElement('p');
    hint.id = 'plantaoDateHint'; hint.className = 'plantao-date-hint';
    hint.textContent = 'Após a meia-noite, mantenha a data em que o plantão começou. Ex.: 23h às 00h40 = 1h40.';
    dateInput.setAttribute('aria-describedby', hint.id);
    dateInput.closest('.controls').insertAdjacentElement('afterend', hint);
    document.getElementById('addRowButton').textContent = '+ Adicionar atendimento';
    document.querySelector('#emptyState b').textContent = 'Nenhum atendimento de plantão nesta visualização.';
    document.querySelector('#dayTemplate').content.querySelector('.eyebrow').textContent = 'PLANTÃO DO DIA';
    const s = document.createElement('script'); s.src = '/plantao-export.js?v=3'; document.body.append(s);
  });
})();
