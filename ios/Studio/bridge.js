// Runs before the page. Hides the web tab bar, tells the app what is on screen, and hands over what a web view can't do itself.
(() => {
  const say = (m) => window.webkit.messageHandlers.studio.postMessage(m);
  const style = document.createElement('style');
  style.textContent = `
    :root { --bar: env(safe-area-inset-bottom) !important; }
    .tabbar { display: none !important; }
    .signin-in { padding-bottom: 110px !important; } /* room for the invite button */
    button, nav a, .tabs { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }`;
  document.documentElement.append(style);

  let last = '', timer;
  const look = () => {
    timer = undefined;
    const open = [...document.querySelectorAll('dialog[open]')].pop(), door = !!document.querySelector('.signin, .door');
    // The colour behind the page, so the strip under the clock matches it.
    const [r, g, b] = open?.classList.contains('prompter') ? [0, 0, 0] : document.querySelector('.signin') ? [11, 47, 54] : (getComputedStyle(document.querySelector('.door') ?? document.body).backgroundColor.match(/[\d.]+/g) ?? [237, 242, 242]).map(Number);
    const now = {
      route: location.hash.replace(/^#\/?/, ''), door, invited: door && /^#invite=/.test(location.hash), app: !!document.querySelector('.app'),
      modal: !!open, ground: [r, g, b], dark: r * 0.3 + g * 0.6 + b * 0.1 < 128, playing: !!document.querySelector('.sidebar nav i'),
      // Only the sections this person may open.
      sections: [...document.querySelectorAll('.sidebar nav a')].map((a) => ({ id: a.hash.slice(2), name: a.querySelector('span')?.textContent ?? '' })),
      waiting: parseInt(document.querySelector('.sidebar .count')?.textContent ?? '0', 10) || 0,
    };
    if (!now.door && !now.app) return;
    const text = JSON.stringify(now);
    if (text !== last) { last = text; say(now); }
  };
  const soon = () => { timer ??= setTimeout(look, 30); };
  new MutationObserver(soon).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'class'] });
  addEventListener('hashchange', soon);

  window.print = () => say({ print: document.title });

  // Sound plays with the ring switch off, and the microphone still gets its own mode while it is in use.
  const audio = navigator.audioSession, media = navigator.mediaDevices;
  if (audio) audio.type = 'playback';
  if (audio && media?.getUserMedia) {
    const ask = media.getUserMedia.bind(media), live = new Set();
    media.getUserMedia = async (want) => {
      audio.type = 'play-and-record';
      try {
        const stream = await ask(want);
        for (const t of stream.getTracks()) {
          live.add(t);
          const stop = t.stop.bind(t), over = () => { live.delete(t); if (!live.size) audio.type = 'playback'; };
          t.stop = () => { stop(); over(); };
          t.addEventListener('ended', over);
        }
        return stream;
      } catch (e) { if (!live.size) audio.type = 'playback'; throw e; }
    };
  }
})();
