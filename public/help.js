(() => {
  const launcher = document.getElementById('helpButton');
  if (!launcher) return;

  const admin = Boolean(document.querySelector('.admin-shell'));
  const slides = admin ? [
    {
      title: 'Criar um usuário',
      controls: ['#newUsername', '#newRole', '#formButton'],
      tips: ['Digite o usuário sem espaços e uma senha com pelo menos 5 caracteres.', 'Escolha Usuário ou Administrador e clique em Criar usuário.']
    },
    {
      title: 'Gerenciar contas',
      controls: ['.user-table thead', 'Editar', 'Excluir'],
      tips: ['Localize a conta na lista.', 'Edite o nome, a senha ou a permissão.', 'Use Excluir para remover uma conta.']
    },
    {
      title: 'Relatórios da equipe',
      controls: ['@report'],
      tips: ['Abra Relatórios para consultar um usuário por dia, mês, ano ou intervalo.', 'Confira chamados e tempo registrado e exporte o resumo ou os detalhes em Excel.']
    }
  ] : [
    {
      title: 'Registrar um chamado',
      controls: ['#newDate', '#addRowButton', '[data-field=opened]'],
      tips: ['Escolha a data do atendimento.', 'Toque em Adicionar chamado e preencha os campos; o salvamento é automático.', 'Chamado aberto começa em NÃO. Troque para SIM quando necessário.']
    },
    {
      title: 'Editar, copiar e proteger',
      controls: ['@preview', '@copy', '.row-lock', '.delete-row'],
      tips: ['No computador, edite na tabela; no celular, toque no chamado. Os três pontos mostram o texto completo.', 'Na janela do atendimento, use o ícone de copiar.', 'Bloqueie a linha para evitar alterações; confirme para desbloquear.', 'O × remove o chamado após confirmação.']
    },
    {
      title: 'Vincular e organizar',
      controls: ['.call-link-button', '@searchUser', '.row-drag'],
      tips: ['Em Vincular, pesquise a pessoa, selecione e confirme.', 'As edições são compartilhadas. Para desvincular, abra o mesmo botão e leia o aviso.', 'Arraste pelo ícone ⠿ para mudar a ordem apenas na sua conta.']
    },
    {
      title: 'Filtrar por data ou período',
      controls: ['#filterDate', '.date-range-toggle', '@pin'],
      tips: ['Escolha uma data, toque em Hoje ou em Ver todas as datas.', 'Em Período, escolha as datas inicial e final e aplique.', 'Use Fixar filtro para guardá-lo na conta; desfixe quando quiser.']
    },
    {
      title: 'Recolher e expandir dias',
      controls: ['@day', '@dayOptions'],
      tips: ['Toque em Recolher dia ou Expandir dia para abrir as opções.', 'Escolha este dia, todos, todos exceto hoje ou datas específicas.']
    },
    {
      title: 'Ordenação e tempos',
      controls: ['@order', '.day-total', '@idle'],
      tips: ['No celular, use Filtros e ordenação. No computador, as setas alternam a ordem e a desativam no terceiro clique.', 'O tempo de cada chamado é calculado pelos horários de início e fim.', 'Mostre o tempo parado pelos filtros do celular ou pela seta em Total no computador.']
    },
    {
      title: 'Abrir chamado no Verdana',
      controls: ['@os', '@verdana'],
      tips: ['Na coluna OS, informe os 10 dígitos e use o ícone para abrir o chamado. Com dois monitores, o navegador pode pedir permissão para usar a outra tela.', 'Para criar um chamado, use Abrir chamado no Verdana; ele também pode abrir no outro monitor. Entre na sua conta se solicitado.']
    },
    {
      title: 'Importar e exportar Excel',
      controls: ['@excel', '@rangeExport'],
      tips: ['Em Exportar chamados, escolha um mês, dia, intervalo ou todas as datas.', 'Também é possível importar uma planilha ou exportar um dia pela lista.']
    },
    {
      title: 'Separar os plantões',
      controls: ['.area-plantao'],
      tips: ['Abra Plantão para registrar os atendimentos separados dos chamados.', 'Use a data em que o plantão começou, inclusive para atendimentos após a meia-noite. Se terminar no dia seguinte, informe os horários normalmente.', 'Em Exportar plantão, escolha um dia, mês, intervalo ou todas as datas.']
    },
    {
      title: 'Usar notas e mudar o tema',
      controls: ['#notesLauncher', '#newNote', '#themeToggle'],
      tips: ['Abra o ícone de Notas para acessar suas anotações pessoais.', 'Crie ou edite notas. Elas ficam salvas na conta.', 'Use o ícone de sol ou lua para trocar o tema.']
    },
    {
      title: 'Voltar ao topo',
      controls: ['@top'],
      tips: ['Ao descer a página, toque na seta no canto inferior esquerdo para voltar ao início.']
    }
  ];

  const dialog = document.createElement('dialog');
  dialog.className = 'help-dialog';
  dialog.setAttribute('aria-labelledby', 'helpTitle');
  dialog.innerHTML = '<div class="help-head"><h2 id="helpTitle">Guia rápido</h2>' +
    '<button type="button" class="help-close" aria-label="Fechar ajuda">×</button></div>' +
    '<details class="help-topics"><summary>Ver assuntos</summary><nav aria-label="Assuntos do guia"></nav></details>' +
    '<h3 class="help-slide-title" tabindex="-1"></h3><div class="help-preview" aria-hidden="true"></div>' +
    '<ol class="help-instructions"></ol><div class="help-navigation">' +
    '<button type="button" class="help-prev">Voltar</button><span class="help-progress" aria-live="polite"></span>' +
    '<button type="button" class="help-next">Próximo</button></div>';
  document.body.append(dialog);

  const title = dialog.querySelector('.help-slide-title');
  const preview = dialog.querySelector('.help-preview');
  const instructions = dialog.querySelector('.help-instructions');
  const previous = dialog.querySelector('.help-prev');
  const next = dialog.querySelector('.help-next');
  const progress = dialog.querySelector('.help-progress');
  const topics = dialog.querySelector('.help-topics');
  const topicsList = topics.querySelector('nav');
  let index = 0;
  let opened = false;
  let seen = false;
  let account = null;
  let saving = false;

  const narrow = matchMedia('(max-width: 700px)');
  const templates = ['rowTemplate', 'dayTemplate']
    .map(id => document.getElementById(id)?.content)
    .filter(Boolean);

  function findControl(selector) {
    return document.querySelector(selector) ||
      templates.map(fragment => fragment.querySelector(selector)).find(Boolean);
  }

  function makePreview(selector) {
    const examples = {
      '@top': '↑  Voltar ao topo',
      '@report': 'Relatórios',
      '@order': narrow.matches ? 'Filtros e ordenação ▾' : 'SOLICITANTE ↕  ·  SETOR ↕',
      '@day': narrow.matches ? 'Segunda-feira, 16 de novembro  ⌃' : 'Recolher dia',
      '@idle': narrow.matches ? '☐ Mostrar tempo parado' : 'TOTAL  ↕  ⌄',
      '@excel': 'Exportar Excel ↓   Importar Excel ↑',
      '.day-total': 'Total do dia  03:55',
      '@preview': '⋯  Ver atendimento completo',
      '@copy': '▢  Copiar texto',
      '@pin': 'Fixar filtro',
      '@searchUser': '⌕  Buscar usuário',
      '@dayOptions': 'Este dia  ·  Todos  ·  Exceto hoje  ·  Escolher dias',
      '@os': 'OS: 2026110770  ↗',
      '@verdana': '↗  Abrir chamado no Verdana',
      '@rangeExport': 'Período  →  Exportar período',
      '.date-range-toggle': 'Período',
      'Editar': 'Editar',
      'Excluir': 'Excluir'
    };
    const actual = {
      '@order': narrow.matches ? '.mobile-sort-bar summary' : 'th .sort-toggle',
      '@day': '.day-toggle',
      '@idle': narrow.matches ? '.mobile-idle-option' : '.idle-toggle',
      '@excel': '.day-summary .export-button'
    };
    const sourceSelector = actual[selector] || (selector.startsWith('@') ? null : selector);
    const original = sourceSelector ? findControl(sourceSelector) : null;
    if ((!original || selector === '.day-total') && examples[selector]) {
      const text = document.createElement('span');
      text.textContent = examples[selector];
      return text;
    }
    if (!original) return document.createElement('span');

    if (original.matches('input, select')) {
      const label = document.createElement('div');
      const caption = document.createElement('small');
      caption.textContent = original.labels?.[0]?.textContent.trim() ||
        original.getAttribute('aria-label') || original.placeholder;
      label.append(caption);
      if (original.type === 'date') {
        const date = document.createElement('time');
        date.className = 'help-preview-date';
        date.dateTime = '2026-11-16';
        date.textContent = '16 de nov. de 2026';
        label.append(date);
        return label;
      }
      const field = original.cloneNode(true);
      field.removeAttribute('id');
      field.removeAttribute('name');
      field.removeAttribute('data-field');
      field.value = selector === '[data-field=service]' ? 'Instalação de aplicativo' : selector === '[data-field=opened]' ? 'NÃO' : '';
      label.append(field);
      return label;
    }

    if (original.matches('thead')) {
      const table = document.createElement('table');
      table.append(original.cloneNode(true));
      return table;
    }

    const control = original.cloneNode(true);
    control.removeAttribute('id');
    control.removeAttribute('style');
    if (selector === '#notesLauncher') control.className = 'help-preview-notes';
    if (selector === '@day') {
      control.className = narrow.matches ? 'help-preview-day-arrow' : 'help-preview-day';
      control.textContent = narrow.matches ? 'Segunda-feira, 16 de novembro  ⌃' : 'Recolher dia';
    }
    if (selector === '@excel') {
      control.textContent = 'Exportar Excel ↓';
      const importButton = [...document.querySelectorAll('.controls .export-button')]
        .find(button => button.textContent.includes('Importar'));
      if (importButton) {
        const pair = document.createElement('div');
        const importPreview = importButton.cloneNode(true);
        importPreview.removeAttribute('style');
        pair.className = 'help-preview-actions';
        pair.append(control, importPreview);
        return pair;
      }
    }
    if (selector === '#themeToggle') control.classList.remove('theme-toggle-fixed');
    return control;
  }

  function render() {
    const slide = slides[index];
    title.textContent = slide.title;
    topicsList.replaceChildren(...slides.map((topic, topicIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = `${topicIndex + 1}. ${topic.title}`;
      if (topicIndex === index) button.setAttribute('aria-current', 'step');
      button.addEventListener('click', () => { index = topicIndex; topics.open = false; render(); title.focus(); });
      return button;
    }));
    preview.replaceChildren(...slide.controls.map((selector, step) => {
      const row = document.createElement('div');
      row.className = 'help-preview-row';
      const pointer = document.createElement('span');
      pointer.className = 'help-pointer';
      pointer.textContent = String(step + 1) + '›';
      const control = document.createElement('span');
      control.className = 'help-preview-control';
      control.append(makePreview(selector));
      row.append(pointer, control);
      return row;
    }));
    instructions.replaceChildren(...slide.tips.map(tip => {
      const item = document.createElement('li');
      item.textContent = tip;
      return item;
    }));
    previous.disabled = index === 0;
    next.textContent = index === slides.length - 1 ? 'Concluir' : 'Próximo';
    progress.textContent = (index + 1) + ' de ' + slides.length;
  }

  function show() {
    if (dialog.open) return;
    index = 0;
    opened = true;
    topics.open = false;
    render();
    dialog.showModal();
    title.focus();
  }

  async function remember() {
    if (!account || seen || saving) return;
    saving = true;
    try {
      const response = await fetch('/api/help/seen', { method: 'PUT' });
      seen = response.ok;
    } catch {
      // A próxima abertura pode tentar gravar novamente.
    } finally {
      saving = false;
    }
  }

  preview.inert = true;
  narrow.addEventListener('change', () => { if (dialog.open) render(); });
  launcher.onclick = show;
  dialog.querySelector('.help-close').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    launcher.focus();
    remember();
  });
  previous.onclick = () => {
    index--;
    render();
    title.focus();
  };
  next.onclick = () => {
    if (index === slides.length - 1) {
      dialog.close();
      return;
    }
    index++;
    render();
    title.focus();
  };

  fetch('/api/session')
    .then(response => response.ok ? response.json() : null)
    .then(session => {
      account = session?.user;
      seen = session?.helpSeen === true;
      if (!account || (account.role === 'admin' && !admin) || seen) return;
      if (!opened) show();
      else if (!dialog.open) remember();
    })
    .catch(() => {});
})();
