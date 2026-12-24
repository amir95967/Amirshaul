// A picture of the result to send to friends: a shot from the game with the numbers on it.
const FONT = 'NSH, "Noto Sans Hebrew", Arial, sans-serif';

export async function resultCard(view, { score, line, note, title = 'מירוץ החיים שלי', link = 'amirshaul.online/game' }) {
  const W = 1080;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  // The shot fills the card
  const k = Math.max(W / view.width, 1010 / view.height);
  g.drawImage(view, (W - view.width * k) / 2, (1010 - view.height * k) / 2, view.width * k, view.height * k);
  g.fillStyle = '#ffc926';
  g.beginPath(); g.moveTo(0, 985); g.lineTo(W, 905); g.lineTo(W, H); g.lineTo(0, H); g.fill();
  g.beginPath(); g.moveTo(W, 0); g.lineTo(W - 560, 0); g.lineTo(W - 590, 150); g.lineTo(W, 150); g.fill();
  g.fillStyle = '#151515';
  g.direction = 'rtl';
  g.textBaseline = 'alphabetic';
  const say = (t, x, y, size, align = 'right', weight = 900, tight = true, most = W - 120) => {
    g.textAlign = align;
    let s = size;
    do { g.font = `${weight} ${s}px ${FONT}`; if ('fontStretch' in g) g.fontStretch = tight ? 'extra-condensed' : 'normal'; s -= 2; } while (g.measureText(t).width > most && s > 14);
    g.fillText(t, x, y);
  };
  say(title, W - 44, 104, 92, 'right', 900, true, 500);
  say(score, W - 60, 1172, 212);
  say(line, W - 60, 1246, 50, 'right', 800, false);
  say(note, W - 60, 1310, 40, 'right', 600, false, 560);
  g.direction = 'ltr';
  say(link, 60, 1310, 40, 'left', 800, false, 420);
  return new Promise((ok, no) => { c.toBlob((b) => (b ? ok(b) : no(new Error('blob'))), 'image/jpeg', 0.9); });
}
