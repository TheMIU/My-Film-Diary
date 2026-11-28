// Static website: filtering and pagination work without a server or API.
const $ = selector => document.querySelector(selector);
// The same public array is the standalone editor's data source.
if (Array.isArray(window.FILMS)) {
  const labels = { loved: 'Loved', 'liked-plus': 'Liked +', liked: 'Liked', mixed: 'Mixed feelings', 'not-for-me': 'Not for me', unrated: 'Not rated yet' };
  const node = (tag, className, text) => { const el = document.createElement(tag); el.className = className; if (text !== undefined) el.textContent = text; return el; };
  const poster = film => {
    const box = node('div', 'poster');
    const source = typeof film.image === 'string' ? film.image : '';
    if (/^\/images\/[a-zA-Z0-9_-]+\.jpg$/.test(source) || /^https:\/\//.test(source)) {
      const image = node('img', ''); image.src = source.startsWith('/') ? '.' + source : source;
      image.alt = film.title + ' poster'; image.width = 360; image.height = 540; image.loading = 'lazy'; image.decoding = 'async';
      image.addEventListener('error', () => { image.hidden = true; box.classList.add('missing-poster'); }); box.append(image);
    }
    return box;
  };
  const elements = window.FILMS.map(film => {
    const title = String(film.title || ''), note = String(film.note || '');
    const card = node('article', 'diary-card');
    Object.assign(card.dataset, { title, year: film.year ? String(film.year) : '', rating: typeof film.imdbRating === 'number' ? String(film.imdbRating) : '', search: `${title} ${film.year || ''} ${note}`.toLowerCase(), type: film.type, feeling: film.feeling, decade: film.year ? String(Math.floor(film.year / 10) * 10) : 'unknown' });
    const button = node('button', 'card-open'); button.type = 'button'; button.setAttribute('aria-label', 'View ' + title);
    const cover = poster(film);
    if (film.feeling !== 'unrated' && labels[film.feeling]) cover.append(node('span', 'feeling-tag', labels[film.feeling]));
    const meta = `${film.type === 'series' ? 'Series' : 'Film'} · ${film.year || 'Year unknown'}`;
    const rating = typeof film.imdbRating === 'number' ? `IMDb ${film.imdbRating.toFixed(1)}/10` : '';
    const brief = node('div', 'card-content'); brief.append(node('h2', 'card-title', title), node('p', 'card-meta', meta + (rating ? ' · ' + rating : '')));
    button.append(cover, brief);
    const template = node('template', 'film-details');
    const detailCover = poster(film); detailCover.classList.add('detail-poster');
    const info = node('div', 'detail-info'); const heading = node('h2', '', title); heading.id = 'detail-title';
    info.append(heading, node('p', 'card-meta', meta), node('p', '', labels[film.feeling] || labels.unrated));
    if (rating) {
      info.append(node('p', 'detail-rating', rating + (Number.isInteger(film.imdbVotes) ? ` · ${film.imdbVotes.toLocaleString('en-US')} votes` : '')));
      if (typeof film.imdbRatingCheckedAt === 'string') info.append(node('p', 'rating-date', 'Checked ' + film.imdbRatingCheckedAt.slice(0, 10)));
    }
    const source = film.imdbRatingSource || film.posterSource;
    if (typeof source === 'string' && /^https:\/\/www\.imdb\.com\/title\/tt\d+\/$/.test(source)) {
      const link = node('a', 'card-source', 'IMDb ↗'); link.href = source; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.setAttribute('aria-label', 'View on IMDb'); info.append(link);
    }
    if (note.trim()) info.append(node('p', 'full-note', note));
    template.content.append(detailCover, info); card.append(button, template); return card;
  });
  $('#card-grid').replaceChildren(...elements);
  const stats = document.querySelectorAll('.stat strong');
  if (stats.length >= 2) { stats[0].textContent = window.FILMS.filter(f => f.type === 'film').length; stats[1].textContent = window.FILMS.filter(f => f.type === 'series').length; }
  const decades = [...new Set(window.FILMS.filter(f => f.year).map(f => Math.floor(f.year / 10) * 10))].sort((a, b) => b - a);
  $('#decade').replaceChildren(new Option('All decades', 'all'), ...decades.map(d => new Option(d + 's', String(d))), ...(window.FILMS.some(f => !f.year) ? [new Option('Year unknown', 'unknown')] : []));
}
const cards = [...document.querySelectorAll('.diary-card')];
const defaults = { search: '', type: 'all', feeling: 'all', decade: 'all', sort: 'best-liked', size: '3' };
let page = 1;

function restore() {
  const query = new URLSearchParams(location.search);
  for (const [id, fallback] of Object.entries(defaults)) {
    const field = $('#' + id);
    let value = query.get(id) ?? fallback;
    if (id === 'size') value = ({ '12': '3', '24': '6', '48': '9' })[value] ?? value;
    field.value = field.tagName === 'SELECT' && ![...field.options].some(option => option.value === value) ? fallback : value;
  }
  page = Math.max(1, Number.parseInt(query.get('page'), 10) || 1);
}
function remember() {
  const query = new URLSearchParams();
  for (const [id, fallback] of Object.entries(defaults)) if ($('#' + id).value !== fallback) query.set(id, $('#' + id).value);
  if (page > 1) query.set('page', String(page));
  try { history.replaceState(null, '', location.pathname + (query.size ? '?' + query : '') + location.hash); } catch { /* Local file preview still works. */ }
}
function pageButton(label, target, options = {}) {
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'page-button'; button.textContent = label;
  if (options.current) { button.setAttribute('aria-current', 'page'); button.setAttribute('aria-label', 'Page ' + label + ', current page'); }
  else if (/^\d+$/.test(label)) button.setAttribute('aria-label', 'Page ' + label);
  button.disabled = !!options.disabled;
  button.addEventListener('click', () => { page = target; render(); $('#results-heading').scrollIntoView({ behavior: 'instant', block: 'start' }); });
  return button;
}
function render() {
  const search = $('#search').value.toLowerCase().trim();
  const type = $('#type').value, feeling = $('#feeling').value, decade = $('#decade').value;
  const matches = cards.filter(card => card.dataset.search.includes(search) &&
    (type === 'all' || card.dataset.type === type) && (feeling === 'all' || card.dataset.feeling === feeling) &&
    (decade === 'all' || card.dataset.decade === decade));
  const sort = $('#sort').value;
  matches.sort((a, b) => {
    const title = a.dataset.title.localeCompare(b.dataset.title);
    if (sort === 'best-liked') {
      const rank = { loved: 0, 'liked-plus': 1, liked: 2, mixed: 3, 'not-for-me': 4, unrated: 5 };
      return (rank[a.dataset.feeling] ?? 4) - (rank[b.dataset.feeling] ?? 4) || title;
    }
    if (sort === 'imdb') return (Number(b.dataset.rating) || -1) - (Number(a.dataset.rating) || -1) || title;
    if (sort === 'title-desc') return -title;
    if (sort === 'newest' || sort === 'oldest') {
      if (!a.dataset.year) return b.dataset.year ? 1 : title;
      if (!b.dataset.year) return -1;
      return (Number(a.dataset.year) - Number(b.dataset.year)) * (sort === 'newest' ? -1 : 1) || title;
    }
    return title;
  });
  const rowsPerPage = Number($('#size').value);
  const columnsPerRow = getComputedStyle($('#card-grid')).gridTemplateColumns.split(' ').length;
  const size = rowsPerPage * columnsPerRow;
  const pages = Math.ceil(matches.length / size);
  page = Math.min(page, Math.max(1, pages));
  const start = (page - 1) * size;
  cards.forEach(card => { card.hidden = true; });
  for (const card of matches.slice(start, start + size)) { card.hidden = false; $('#card-grid').append(card); }
  $('#count').textContent = matches.length ? `Showing ${start + 1}–${Math.min(start + size, matches.length)} of ${matches.length} ${matches.length === 1 ? 'entry' : 'entries'}` : 'No matching entries';
  $('#empty').hidden = !!matches.length;
  $('#page-status').textContent = pages ? `Page ${page} of ${pages}` : '';
  const pagination = $('#pagination'); pagination.replaceChildren(); pagination.hidden = pages <= 1;
  if (pages > 1) {
    pagination.append(pageButton('← Previous', page - 1, { disabled: page === 1 }));
    const numbered = [...new Set([1, ...Array.from({ length: 5 }, (_, index) => page - 2 + index).filter(n => n > 1 && n < pages), pages])];
    let previous = 0;
    for (const number of numbered) {
      if (previous && number - previous > 1) { const gap = document.createElement('span'); gap.textContent = '…'; gap.setAttribute('aria-hidden', 'true'); pagination.append(gap); }
      pagination.append(pageButton(String(number), number, { current: number === page })); previous = number;
    }
    pagination.append(pageButton('Next →', page + 1, { disabled: page === pages }));
  }
  $('#clear-filters').disabled = Object.entries(defaults).every(([id, value]) => $('#' + id).value === value) && page === 1;
  remember();
}
for (const id of Object.keys(defaults)) $('#' + id).addEventListener('input', () => { page = 1; render(); });
$('#clear-filters').addEventListener('click', () => { for (const [id, value] of Object.entries(defaults)) $('#' + id).value = value; page = 1; render(); });
window.addEventListener('popstate', () => { restore(); render(); });
window.addEventListener('resize', () => render());
for (const image of document.querySelectorAll('.poster img')) image.addEventListener('error', () => { image.hidden = true; image.parentElement.classList.add('missing-poster'); });
restore(); render();

const popup = $('#film-popup');
for (const card of cards) card.querySelector('.card-open').addEventListener('click', () => {
  $('#popup-content').replaceChildren(card.querySelector('template').content.cloneNode(true));
  popup.showModal();
});
$('#close-popup').addEventListener('click', () => popup.close());
popup.addEventListener('click', event => { if (event.target === popup) { const box = popup.getBoundingClientRect(); if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) popup.close(); } });
