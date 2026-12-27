// "Pick a date" on the past prompts page: a pop-up month calendar. Every day that has a prompt is a link
// in that prompt's colour. Loaded by wall.js on the first tap; the days come from /archive/days.
(function () {
  const C = window.WDIDColors;
  const pad = n => String(n).padStart(2, '0');
  const say = (y, m, d, opts) => new Date(Date.UTC(y, m, d, 12)).toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' });
  let box, days, first, last, year, month;

  async function open() {
    if (!days) {
      const response = await fetch('/archive/days');
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const list = await response.json();                   // [date, colour, prompt], newest first
      if (!list.length) throw new Error('No days');
      days = new Map(list.map(([date, color, prompt]) => [date, { color, prompt }]));
      last = list[0][0]; first = list[list.length - 1][0];
    }
    if (!box) build();
    [year, month] = [+last.slice(0, 4), +last.slice(5, 7) - 1];
    // Start on the month of the flyers behind it
    const here = document.querySelector('.archive .mini[data-date]');
    if (here) [year, month] = [+here.dataset.date.slice(0, 4), +here.dataset.date.slice(5, 7) - 1];
    draw();
    box.showModal();
  }

  function build() {
    box = document.createElement('dialog');
    box.className = 'cal';
    box.setAttribute('aria-labelledby', 'cal-title');
    box.innerHTML = `<div class="cal-in">
      <div class="cal-head">
        <button type="button" class="cal-step" data-step="-1" aria-label="Month before">←</button>
        <h2 id="cal-title" aria-live="polite"></h2>
        <button type="button" class="cal-step" data-step="1" aria-label="Month after">→</button>
      </div>
      <div class="cal-week" aria-hidden="true">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => `<span>${d}</span>`).join('')}</div>
      <div class="cal-days"></div>
      <button type="button" class="cal-close">Close</button>
    </div>`;
    document.body.append(box);
    box.addEventListener('click', e => {
      const step = e.target.closest('.cal-step');
      if (step) {
        const d = new Date(Date.UTC(year, month + Number(step.dataset.step), 1));
        year = d.getUTCFullYear(); month = d.getUTCMonth();
        draw();
      } else if (e.target === box || e.target.closest('.cal-close')) box.close();     // the backdrop counts as the dialog
    });
  }

  function draw() {
    const key = `${year}-${pad(month + 1)}`, blanks = new Date(Date.UTC(year, month, 1)).getUTCDay();
    const total = new Date(Date.UTC(year, month + 1, 0)).getUTCDate(), grid = box.querySelector('.cal-days');
    box.querySelector('h2').textContent = say(year, month, 1, { month: 'long', year: 'numeric' });
    box.querySelector('[data-step="-1"]').disabled = key <= first.slice(0, 7);
    box.querySelector('[data-step="1"]').disabled = key >= last.slice(0, 7);
    grid.replaceChildren(...Array.from({ length: total }, (_, i) => {
      const date = `${key}-${pad(i + 1)}`, day = days.get(date), cell = document.createElement(day ? 'a' : 'span');
      cell.textContent = i + 1;
      if (!i) cell.style.gridColumnStart = blanks + 1;
      if (day) {
        cell.href = `/prompt/${date}`;
        cell.title = day.prompt;
        cell.setAttribute('aria-label', `${say(year, month, i + 1, { month: 'long', day: 'numeric' })}: ${day.prompt}`);
        cell.style.setProperty('--shade', C.shadeFor(day.color));
      }
      return cell;
    }));
  }

  window.WDIDCalendar = { open };
})();
