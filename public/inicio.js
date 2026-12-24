/*
  Roda antes da primeira pintura, fora dos módulos: sem isso uma página nova com o movimento pausado
  animaria por um instante, e a troca de página começaria antes de alguém poder ajustá-la ou dispensá-la.
*/
/* global document, window, localStorage, matchMedia, addEventListener, innerWidth, innerHeight, getComputedStyle, URL */
(function () {
  var root = document.documentElement;
  var paused;
  try {
    paused = localStorage.getItem('movimento') === 'pausado';
  } catch {
    paused = false;
  }
  if (paused || matchMedia('(prefers-reduced-motion: reduce)').matches) root.setAttribute('data-still', '');

  /* Quem clicou no convite já está dentro do túnel: esta página continua a viagem (components/tunnel-enter.ts). */
  var tunnel = /\/(sala-de-guerra|en\/war-room)\/?$/.test(window.location.pathname);
  var entering = function () {
    try {
      return window.sessionStorage.getItem('entrada') === '1';
    } catch {
      return false;
    }
  };
  if (tunnel && entering()) {
    window.sessionStorage.removeItem('entrada');
    if (!root.hasAttribute('data-still')) root.setAttribute('data-entrada', '');
  }

  /** O nome que uma página de caso ou de projeto leva no título; vazio nas outras. */
  var nameOf = function (entry) {
    var found = entry && /\/(casos|cases|projetos|projects)\/([^/]+)\/?$/.exec(new URL(entry.url).pathname);
    if (!found) return '';
    return (found[1] === 'casos' || found[1] === 'cases' ? 'caso-' : 'projeto-') + found[2];
  };

  /* Só viaja o nome do par de páginas: os outros nomes da lista trocam com o resto. */
  var keepOnly = function (from, to) {
    var travelling = nameOf(to) || nameOf(from);
    var found = false;
    document.querySelectorAll('[data-nome]').forEach(function (element) {
      var mine = element.getAttribute('data-nome') === travelling;
      found = found || mine;
      element.style.viewTransitionName = mine ? travelling : 'none';
    });
    return found;
  };

  var toneAt = function () {
    var hash = window.location.hash;
    var byHash = hash && hash.length > 1 ? document.getElementById(hash.slice(1)) : null;
    var anchor = byHash || document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    var toned = (anchor && anchor.closest('[data-tone]')) || document.body;
    return {
      element: toned,
      tone: toned.getAttribute('data-tone') || document.body.getAttribute('data-tone') || 'paper',
    };
  };

  /* A troca pode ser cancelada pelo navegador (página sem adesão, navegação repetida): não é erro nosso. */
  var ignore = function () {};
  var quiet = function (transition) {
    transition.ready.catch(ignore);
    transition.finished.catch(ignore);
  };

  /*
    Ida e volta rápida: o Chrome às vezes rejeita uma troca que nem entrega à página (sem `viewTransition`
    no evento), e a promessa solta vira erro no console. A troca só deixa de animar.
  */
  addEventListener('unhandledrejection', function (event) {
    var reason = event.reason;
    /* "opt-in disabled" é defeito nosso (a página chegou sem a adesão): esse aparece. */
    if (
      reason &&
      reason.name === 'InvalidStateError' &&
      /^Transition was aborted/.test(reason.message) &&
      !/opt-in disabled/.test(reason.message)
    )
      event.preventDefault();
  });

  addEventListener('pageswap', function (event) {
    var transition = event.viewTransition;
    if (!transition) return;
    quiet(transition);
    // Na entrada do túnel a tela já é a da outra página: não há o que animar.
    if (root.hasAttribute('data-still') || entering()) {
      transition.skipTransition();
      return;
    }
    keepOnly(event.activation.from, event.activation.entry);
    try {
      window.sessionStorage.setItem('vt-tone', toneAt().tone);
      window.sessionStorage.setItem('vt-path', window.location.pathname);
    } catch {
      /* ignore */
    }
  });

  addEventListener('pagereveal', function (event) {
    var transition = event.viewTransition;
    if (!transition) return;
    quiet(transition);
    if (root.hasAttribute('data-still')) {
      transition.skipTransition();
      return;
    }
    var activation = window.navigation && window.navigation.activation;
    var travels = !!activation && keepOnly(activation.from, activation.entry);
    root.toggleAttribute('data-viagem', travels);
    var here = toneAt();
    var prevTone;
    var prevPath;
    try {
      prevTone = window.sessionStorage.getItem('vt-tone') || '';
      prevPath = window.sessionStorage.getItem('vt-path') || '';
      window.sessionStorage.removeItem('vt-tone');
      window.sessionStorage.removeItem('vt-path');
    } catch {
      prevTone = '';
      prevPath = '';
    }
    var nightPath = /\/(sala-de-guerra|en\/war-room)\/?$/;
    var involvesNight =
      (nightPath.test(window.location.pathname) || nightPath.test(prevPath)) &&
      window.location.pathname !== prevPath;
    // Entre tons opostos (tinta <-> papel/cinza) ou entrada/saída do túnel: varredura com clip-path, sem cinza.
    var opposite = (!!prevTone && (prevTone === 'ink') !== (here.tone === 'ink')) || involvesNight;
    root.toggleAttribute('data-vt-wipe', opposite);
    // O que sai se apaga sobre o tom do que chega: sem clarão entre duas telas escuras.
    root.style.setProperty('--vt-fundo', getComputedStyle(here.element).backgroundColor);
    // O cabeçalho é transparente no topo: atrás dele aparece o tom da página que chega.
    root.style.setProperty('--vt-cabecalho', getComputedStyle(document.body).backgroundColor);
    var header = document.querySelector('body > header');
    var bottom = header ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
    root.style.setProperty('--vt-topo', bottom + 'px');
  });
})();
