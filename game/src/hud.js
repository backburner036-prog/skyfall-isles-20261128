const $ = (id) => document.getElementById(id);

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class Hud {
  constructor({ onPlay, onRestart }) {
    this.onPlay = onPlay;
    this.onRestart = onRestart;
    this.title = $('title');
    this.win = $('win');
    this.lose = $('lose');
    this.hud = $('hud');
    this.stats = $('stats');
    this.shardsEl = $('stat-shards');
    this.integrityEl = $('stat-integrity');
    this.waveEl = $('stat-wave');
    this.scoreEl = $('stat-score');
    this.toastEl = $('toast');
    this.muteEl = $('mute-indicator');
    this.slots = [...document.querySelectorAll('.slot')];
    this.toastTimer = 0;

    $('play-button').addEventListener('click', () => this.onPlay());
    $('restart-win').addEventListener('click', () => this.onRestart());
    $('restart-lose').addEventListener('click', () => this.onRestart());
  }

  showTitle() {
    this.title.classList.remove('hidden');
    this.win.classList.add('hidden');
    this.lose.classList.add('hidden');
    this.hud.classList.remove('on');
  }

  showPlay() {
    this.title.classList.add('hidden');
    this.win.classList.add('hidden');
    this.lose.classList.add('hidden');
    this.hud.classList.add('on');
  }

  showWin({ score, time }) {
    this.win.classList.remove('hidden');
    this.lose.classList.add('hidden');
    this.title.classList.add('hidden');
    $('win-score').textContent = String(score);
    $('win-time').textContent = formatTime(time);
  }

  showLose({ score, shards, time, cause }) {
    this.lose.classList.remove('hidden');
    this.win.classList.add('hidden');
    this.title.classList.add('hidden');
    $('lose-score').textContent = String(score);
    $('lose-shards').textContent = `${shards} / 12`;
    $('lose-time').textContent = formatTime(time);
    if (cause === 'integrity') {
      $('lose-title').textContent = 'The isles gave way.';
      $('lose-text').textContent = 'The rim crumbled to nothing. Anchor Roots hold the edge — place them before you build outward, and mine inward instead of chasing the view.';
    } else {
      $('lose-title').textContent = 'The void takes you.';
      $('lose-text').textContent = 'You stepped off the isles. Watch the rim: fallen blocks leave holes, and the next crumble wave takes more.';
    }
  }

  update({ shards, total, integrity, nextWave, score }) {
    this.shardsEl.textContent = `${shards} / ${total}`;
    this.integrityEl.textContent = `${integrity}%`;
    this.waveEl.textContent = `${Math.ceil(nextWave)}s`;
    this.scoreEl.textContent = String(score);
    this.stats.classList.toggle('low', integrity <= 35);
  }

  select(index) {
    this.slots.forEach((slot, i) => slot.classList.toggle('active', i === index));
  }

  setMuted(muted) {
    this.muteEl.classList.toggle('on', muted);
  }

  toast(text, ms = 1900) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }
}
