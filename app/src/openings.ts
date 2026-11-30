// The opening book (public/openings.json, from Lichess's CC0 chess-openings list): name and ECO code of a game's
// opening, and the move where it left the book. Pure apart from loadBook.
export type Book = Map<string, [eco: string, name: string]>;
export type Opening = { eco: string; name: string; family: string; bookEnd: number }; // bookEnd: last move number in the book

// A position without the move counters, so the same position matches however it was reached.
export const epd = (fen: string) => fen.split(' ').slice(0, 4).join(' ');

let book: Promise<Book> | null = null;
export function loadBook(): Promise<Book> {
  return (book ??= fetch(new URL(`${import.meta.env.BASE_URL}openings.json`, location.href))
    .then((r) => r.json() as Promise<[string, string, string][]>)
    .then((rows) => new Map(rows.map(([p, eco, name]) => [p, [eco, name]]))));
}

// The deepest named position the game reached. The game leaves the book at its first move into a position
// the book doesn't know (later transpositions back into it still name the opening).
export function openingOf(moves: { after: string; before: string }[], b: Book): Opening | null {
  let found: [string, string] | undefined, bookEnd = 0, inBook = true;
  for (const m of moves) {
    const hit = b.get(epd(m.after));
    if (hit) found = hit;
    if (inBook && hit) bookEnd = +m.after.split(' ')[5] - (m.after.split(' ')[1] === 'w' ? 1 : 0);
    else inBook = false;
  }
  return found ? { eco: found[0], name: found[1], family: found[1].split(':')[0], bookEnd } : null;
}
