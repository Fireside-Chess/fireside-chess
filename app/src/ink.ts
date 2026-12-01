// Ink marks (ui-kit "Ink"): a choice is ringed or underlined by hand, never filled. Three variants of each stroke,
// picked at random, drawn on along the path (CSS animates stroke-dashoffset with pathLength 1).
const RINGS = [
  'M18 34C14 14 52 4 78 10C96 15 94 44 70 52C44 60 8 52 10 32C11 22 22 15 34 12',
  'M24 14C46 4 88 8 92 30C95 50 60 58 36 54C12 50 4 32 16 20C24 12 40 9 52 9',
  'M50 6C78 6 96 20 90 38C84 54 48 58 26 50C6 42 8 20 28 11C38 7 52 7 62 9',
];
const LINES = ['M2 6C30 4 60 7 98 4', 'M3 5C28 7 64 3 97 6', 'M1 4C34 6 66 5 99 5'];
const NS = 'http://www.w3.org/2000/svg';
import { play } from './sound.ts';

export type Mark = 'ring' | 'line';
export function mark(host: Element, kind: Mark, animate = true) {
  const paths = kind === 'ring' ? RINGS : LINES;
  const svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
  svg.setAttribute('viewBox', kind === 'ring' ? '0 0 100 60' : '0 0 100 10');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('ink', kind);
  if (!animate) svg.classList.add('still');
  path.setAttribute('d', paths[Math.floor(Math.random() * paths.length)]);
  path.setAttribute('pathLength', '1');
  svg.append(path);
  host.append(svg);
  return svg;
}

// A radio group drawn as printed options: the checked one gets the row's mark (data-mark), redrawn on change.
export function inkRow(row: HTMLElement) {
  const kind = (row.dataset.mark ?? 'ring') as Mark;
  const draw = (animate: boolean) => {
    row.querySelectorAll('.ink').forEach((s) => s.remove());
    const on = row.querySelector<HTMLInputElement>('input:checked');
    if (on) mark(on.parentElement!, kind, animate);
  };
  row.addEventListener('change', () => { draw(true); play('nib'); }); // a nib scratch as the choice is marked
  draw(false);
  return { redraw: () => draw(false) };
}
