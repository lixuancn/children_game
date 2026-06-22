export const GameState = Object.freeze({
  MENU: 'MENU', TUTORIAL: 'TUTORIAL', READY: 'READY', PLAYING: 'PLAYING',
  KNIFE_FLYING: 'KNIFE_FLYING', PAUSED: 'PAUSED', LEVEL_FAILED: 'LEVEL_FAILED',
  LEVEL_CLEARED: 'LEVEL_CLEARED', GAME_COMPLETED: 'GAME_COMPLETED',
});

const results = new Set([GameState.LEVEL_FAILED, GameState.LEVEL_CLEARED, GameState.GAME_COMPLETED]);

export function createStateMachine(initial = GameState.MENU) {
  let state = initial;
  let resumeState = null;
  const listeners = new Set();

  function resolve(event) {
    if (event === 'EXIT_TO_MENU') return GameState.MENU;
    if (state === GameState.MENU && event === 'SHOW_TUTORIAL') return GameState.TUTORIAL;
    if (state === GameState.TUTORIAL && event === 'TUTORIAL_DONE') return GameState.MENU;
    if ((state === GameState.MENU || results.has(state)) && event === 'START_LEVEL') return GameState.READY;
    if ((results.has(state) || state === GameState.PAUSED) && event === 'RETRY') return GameState.READY;
    if (state === GameState.READY && event === 'COUNTDOWN_DONE') return GameState.PLAYING;
    if (state === GameState.PLAYING && event === 'THROW') return GameState.KNIFE_FLYING;
    if ((state === GameState.PLAYING || state === GameState.KNIFE_FLYING) && event === 'PAUSE') return GameState.PAUSED;
    if (state === GameState.PAUSED && event === 'RESUME') return resumeState;
    if (state === GameState.KNIFE_FLYING && event === 'HIT_OK') return GameState.PLAYING;
    if (state === GameState.KNIFE_FLYING && event === 'COLLISION') return GameState.LEVEL_FAILED;
    if (state === GameState.KNIFE_FLYING && event === 'HIT_LAST') return GameState.LEVEL_CLEARED;
    if (state === GameState.KNIFE_FLYING && event === 'HIT_FINAL') return GameState.GAME_COMPLETED;
    return null;
  }

  return {
    getState: () => state,
    can: (event) => resolve(event) !== null,
    transition(event, payload) {
      const from = state;
      const to = resolve(event);
      if (!to) return { accepted: false, from, to: from, reason: `不能在 ${from} 执行 ${event}` };
      if (event === 'PAUSE') resumeState = from;
      state = to;
      if (event === 'RESUME') resumeState = null;
      const result = { accepted: true, from, to, event, payload };
      listeners.forEach((listener) => listener(result));
      return result;
    },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  };
}
