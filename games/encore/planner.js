(() => {
  const form = document.querySelector('#planner');
  const fields = form.elements;
  const $ = (id) => document.getElementById(id);
  const list = [];
  const originals = ['Neon Rush', 'Golden Hour', 'Overdrive', 'Moonlit'];
  const guestNames = () => fields.guests.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);

  function button(text, label, fn) {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = text;
    el.setAttribute('aria-label', label);
    el.onclick = fn;
    return el;
  }

  function preview() {
    document.querySelector('.ticket').dataset.theme = fields.theme.value;
    $('stamp').textContent = fields.theme.selectedOptions[0].text + ' / ' + fields.access.selectedOptions[0].text;
    $('name').textContent = fields.title.value.trim() || 'Your karaoke night';
    $('date').textContent = [fields.when.value,fields.venue.value].filter(Boolean).join(' · ');
    $('note').textContent = fields.details.value;
    const guests = guestNames().length;
    $('count').textContent = guests + ' guest' + (guests===1?'':'s') + ' / ' + list.length + ' song' + (list.length===1?'':'s');
  }

  function draw() {
    $('set').replaceChildren(...list.map((s,i) => {
      const item = document.createElement('li');
      const title = document.createElement('span');
      title.textContent = s.title;
      item.append(title);
      if (i) item.append(button('↑','Move up '+s.title,() => {
        list.splice(i-1,0,...list.splice(i,1));
        draw();
      }));
      item.append(button('×','Remove '+s.title,() => {list.splice(i,1);draw();}));
      return item;
    }));
    preview();
  }

  function videoId(value) {
    try {
      const url = new URL(value.trim())
      if (!['https:', 'http:'].includes(url.protocol)) return null
      const domain = url.hostname.replace(/^(www|m|music)\./,'')
      const [,kind,key] = url.pathname.split('/')
      let id
      if (domain === 'youtu.be') id = kind
      if (['youtube.com','youtube-nocookie.com'].includes(domain))
        id = kind === 'watch' ? url.searchParams.get('v') : ['embed','live','shorts'].includes(kind) ? key : null
      return /^[a-zA-Z0-9_-]{11}$/.test(id || '') ? id : null
    } catch { return null }
  }

  function add(title,link='') {
    const id = link && videoId(link);
    if (!title) throw Error('Add a title for this song.');
    if (link && !id) throw Error('Check the YouTube link.');
    if (list.length>=50) throw Error('An event holds up to 50 songs.');
    const normalized = id ? 'https://youtu.be/'+id : '';
    if (list.some(s=>normalized ? s.link===normalized : !s.link && s.title.toLowerCase()===title.toLowerCase())) {
      throw Error('Already on the list.');
    }
    list.push({title,link:normalized});
    draw();
    $('feedback').textContent = 'Added '+title+'.';
  }

  function addFields() {
    add(fields.song.value.trim(),fields.video.value.trim());
    fields.song.value = fields.video.value = '';
  }
  $('append').onclick = () => {
    try {addFields();} catch (err) {$('feedback').textContent=err.message;}
  };
  for (const title of originals) {
    $('originals').append(button('+ '+title,'Add '+title,() => {
      try {add(title);} catch (err) {$('feedback').textContent=err.message;}
    }));
  }
  form.oninput = preview;
  form.onsubmit = e => {
    e.preventDefault();
    try {
      const guests = guestNames();
      if (!fields.title.value.trim()) throw Error('Enter an event name.');
      if (guests.length>32 || guests.some(n=>n.length>40) || new Set(guests).size!==guests.length) {
        throw Error('Use up to 32 distinct names of 40 characters or fewer.');
      }
      if (fields.song.value.trim() || fields.video.value.trim()) addFields();
      const plan = {format:'encore/1',guests,songs:list};
      for (const key of ['title','theme','access','when','venue','details']) plan[key]=fields[key].value.trim();
      const url = URL.createObjectURL(new Blob([JSON.stringify(plan,null,2)],{type:'application/json'}));
      const download = document.createElement('a');
      download.href=url;
      download.download='night.encore.json';
      download.click();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      $('feedback').textContent='Open the file in Encore under Start event.';
    } catch (err) {$('feedback').textContent=err.message;}
  };
  draw();
})();
