// Where the campaign is kept between visits. What a save means is decided in core/meta/save.blood; the
// one thing added here is the mark that a raid ended in a crash, since a crashed game can't say so.
const KEY = 'tark-commando.campaign';

export const read = () => localStorage.getItem(KEY);
export const write = (text) => localStorage.setItem(KEY, text);

// Keeps a save that can't be read, so starting again doesn't destroy it.
export const setAside = (text) => localStorage.setItem(`${KEY}.unreadable`, text);

export function markCrashed() {
  const text = read();
  if (!text) return;
  const save = JSON.parse(text);
  if (save.in_raid) write(JSON.stringify({ ...save, crashed: true }));
}

export function download(text) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  link.download = 'tark-commando-save.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

// Two tabs on one save would overwrite each other. The lock lasts as long as the tab does. Browsers
// only offer locks on secure pages; elsewhere this lets the game run.
export function claim() {
  if (!navigator.locks) return Promise.resolve(true);
  return new Promise((resolve) => {
    navigator.locks.request(KEY, { ifAvailable: true }, (lock) => {
      resolve(lock !== null);
      return lock ? new Promise(() => {}) : undefined;
    });
  });
}
