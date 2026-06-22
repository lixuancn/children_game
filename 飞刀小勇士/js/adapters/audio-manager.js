export function createAudioManager(initialMuted = false) {
  let muted = initialMuted;
  let context = null;
  async function unlock() {
    if (muted) return false;
    try {
      context ||= new (window.AudioContext || window.webkitAudioContext)();
      if (context.state === 'suspended') await context.resume();
      return true;
    } catch { return false; }
  }
  function tone(frequency, duration = .08, type = 'sine', gainValue = .055) {
    if (muted || !context || context.state !== 'running') return;
    try {
      const now = context.currentTime;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.setValueAtTime(frequency, now);
      oscillator.type = type;
      gain.gain.setValueAtTime(gainValue, now);
      gain.gain.exponentialRampToValueAtTime(.001, now + duration);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(now); oscillator.stop(now + duration);
    } catch { /* Audio is always optional. */ }
  }
  return {
    unlock,
    play(name) {
      const sounds = { throw: [420, .07, 'sine'], hit: [720, .1, 'sine'], collision: [170, .16, 'triangle'], warning: [580, .1, 'sine'], clear: [880, .25, 'sine'], button: [320, .05, 'sine'] };
      if (sounds[name]) tone(...sounds[name]);
    },
    setMuted(value) { muted = Boolean(value); },
    get muted() { return muted; },
  };
}
