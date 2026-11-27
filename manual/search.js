// Search box of the encyclopedia; INDEX is prepended by manual/build.ts.
(() => {
  const input = document.getElementById('q');
  const hits = document.getElementById('hits');
  if (!input || !hits) return;
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const render = () => {
    const q = norm(input.value.trim());
    if (!q) {
      hits.hidden = true;
      return;
    }
    const found = INDEX.filter((e) => norm(`${e.t} ${e.d}`).includes(q)).slice(0, 12);
    hits.innerHTML = found.length
      ? found.map((e) => `<li><a href="${e.u}"><b>${e.t}</b><small>${e.d}</small></a></li>`).join('')
      : '<li class="none">Nothing found</li>';
    hits.hidden = false;
  };
  input.addEventListener('input', render);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const first = hits.querySelector('a');
      if (first) location.href = first.getAttribute('href');
    } else if (e.key === 'Escape') {
      input.value = '';
      render();
    }
  });
})();
