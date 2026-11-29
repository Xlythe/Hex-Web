import { BoardMatrix, Coordinate, Player } from './types';

const DX = [-1, 1, 0, 0, -1, 1];
const DY = [0, 0, -1, 1, 1, -1];
const INF = 100_000;

interface Node {
  parent: Node | null;
  move: number;
  justMoved: number;
  nextMove: number;
  children: Node[];
  visits: number;
  wins: number;
  amafWins: number;
  amafVisits: number;
}

/** A separate Monte Carlo tree search bot. Cell indexes are column*size+row. */
export class AiPlayerTree {
  constructor(private readonly simulations = 3500, private readonly seed?: number) {}

  public getMove(boardMatrix: BoardMatrix, player: Player, emptyCells: Coordinate[], allowSwap = false): Coordinate | null {
    if (emptyCells.length === 0) return null;
    const size = boardMatrix.length;
    const board = new Int8Array(size * size);
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) board[col * size + row] = boardMatrix[row][col] ?? 0;
    }
    const move = this.choose(board, size, player, allowSwap);
    if (move < 0) return null;
    if (move === board.length) {
      const opening = board.indexOf(Player.ONE);
      return { r: opening % size, c: Math.floor(opening / size) };
    }
    return { r: move % size, c: Math.floor(move / size) };
  }

  private choose(position: Int8Array, size: number, player: number, allowSwap: boolean): number {
    if (position.every(value => value === 0)) {
      const center = Math.floor(size / 2);
      return center * size + center;
    }
    const forced = winningMove(position, size, player, allowSwap);
    if (forced >= 0) return forced;

    const priority = priorities(position, size, player);
    // Include the opening cell: an off-diagonal swap can make it legal again.
    const order = Array.from(position.keys()).sort((a, b) => priority[b] - priority[a] || a - b);
    const root = makeNode(null, -1, 3 - player);
    root.nextMove = allowSwap ? -1 : 0;
    const state = new Int8Array(position.length);
    const remaining = new Int16Array(position.length);
    const slots = new Int16Array(position.length);
    const rings = neighborRings(size);
    const random = seededRandom(this.seed ?? Math.floor(Math.random() * 0xffffffff));
    for (let sample = 0; sample < this.simulations; sample++) {
      state.set(position);
      let node = root;
      let turn = player;
      while (true) {
        const capacity = 2 + Math.floor(Math.sqrt(node.visits));
        if (node.children.length < capacity) {
          while (node.nextMove >= 0 && node.nextMove < order.length && state[order[node.nextMove]] !== 0) {
            node.nextMove++;
          }
        }
        if (node.nextMove < order.length && node.children.length < capacity) {
          const move = node.nextMove === -1 ? position.length : order[node.nextMove];
          node.nextMove++;
          apply(state, size, move, turn);
          const child = makeNode(node, move, turn);
          node.children.push(child);
          node = child;
          turn = 3 - turn;
          break;
        }
        if (node.children.length === 0) break;
        node = select(node, random);
        apply(state, size, node.move, turn);
        turn = 3 - turn;
      }
      const winner = rollout(state, size, turn, node.move, remaining, slots, rings, random);
      for (let path: Node | null = node; path; path = path.parent) {
        path.visits++;
        if (path.justMoved === winner) path.wins++;
        // At a swap-eligible root, the opening's owner can change.
        if (path === root && allowSwap) continue;
        for (const child of path.children) {
          if (state[child.move] === child.justMoved) {
            child.amafVisits++;
            if (child.justMoved === winner) child.amafWins++;
          }
        }
      }
    }
    let best: Node | null = null;
    for (const child of root.children) {
      if (!best || child.visits > best.visits || child.visits === best.visits && child.wins > best.wins) best = child;
    }
    return best?.move ?? (allowSwap ? position.length : order.find(cell => position[cell] === 0) ?? -1);
  }
}

function makeNode(parent: Node | null, move: number, justMoved: number): Node {
  return { parent, move, justMoved, nextMove: 0, children: [], visits: 0, wins: 0, amafVisits: 0, amafWins: 0 };
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ state >>> 15, 1 | state);
    value = (value + Math.imul(value ^ value >>> 7, 61 | value)) ^ value;
    return ((value ^ value >>> 14) >>> 0) / 0x100000000;
  };
}

function select(node: Node, random: () => number): Node {
  let best = node.children[0];
  let bestScore = -Infinity;
  const logVisits = Math.log(node.visits + 1);
  for (const child of node.children) {
    const direct = child.wins / child.visits;
    // RAVE estimates moves from later placements until direct evidence dominates.
    const beta = child.amafVisits / (child.amafVisits + child.visits + child.amafVisits * child.visits / 300);
    const shared = child.amafVisits === 0 ? direct : child.amafWins / child.amafVisits;
    const score = direct + beta * (shared - direct)
      + 0.45 * Math.sqrt(logVisits / child.visits)
      + random() * 1e-9;
    if (score > bestScore) { best = child; bestScore = score; }
  }
  return best;
}

function neighborRings(size: number): Int16Array[] {
  const dx = [1, 1, 0, -1, -1, 0];
  const dy = [0, -1, -1, 0, 1, 1];
  return Array.from({length: size * size}, (_, cell) =>
    Int16Array.from(dx, (step, dir) => {
      const x = Math.floor(cell / size) + step;
      const y = cell % size + dy[dir];
      return x >= 0 && y >= 0 && x < size && y < size ? x * size + y : -1;
    }));
}

// The two friendly endpoints flank the remaining connector in the six-cell
// ring around the opponent's attack.
function bridgeReply(board: Int8Array, turn: number, ring: Int16Array): number {
  for (let dir = 0; dir < 6; dir++) {
    const gap = ring[dir];
    if (gap < 0 || board[gap] !== 0) continue;
    const a = ring[(dir + 5) % 6], b = ring[(dir + 1) % 6];
    if (a >= 0 && b >= 0 && board[a] === turn && board[b] === turn) return gap;
  }
  return -1;
}

function rollout(board: Int8Array, size: number, turn: number, previous: number,
                 remaining: Int16Array, slots: Int16Array, rings: Int16Array[], random: () => number): number {
  let count = 0;
  for (let cell = 0; cell < board.length; cell++) {
    if (board[cell] === 0) {
      slots[cell] = count;
      remaining[count++] = cell;
    }
  }
  while (count > 0) {
    const reply = previous >= 0 && previous < board.length ? bridgeReply(board, turn, rings[previous]) : -1;
    const selected = reply >= 0 ? slots[reply] : Math.floor(random() * count);
    previous = remaining[selected];
    board[previous] = turn;
    const last = remaining[--count];
    slots[last] = selected;
    remaining[selected] = last;
    turn = 3 - turn;
  }
  return connected(board, size, Player.ONE) ? Player.ONE : Player.TWO;
}

/** The same bounded tactical search as the Android bots, in column-major order. */
export function winningMove(board: Int8Array, size: number, player: number, canSwap: boolean): number {
  const empty = board.reduce((count, cell) => count + Number(cell === 0), 0);
  const stones = board.reduce((count, cell) => count + Number(cell === player), 0);
  if (canSwap || empty === board.length) return -1;
  let block = -1;
  for (let cell = 0; cell < board.length; cell++) {
    if (board[cell]) continue;
    board[cell] = player;
    const won = stones >= size - 1 && connected(board, size, player);
    board[cell] = 3 - player;
    if (board.length - empty - stones >= size - 1 && connected(board, size, 3 - player)) block = cell;
    board[cell] = 0;
    if (won) return cell;
  }
  if (block >= 0) return block;
  if (empty <= 8) {
    // Only the original vacancies vary. A base-three digit stores the stone at
    // each one, and the side to move is implicit in the number of placements.
    const cells: number[] = [];
    const powers: number[] = [];
    for (let i = 0; i < board.length; i++) {
      if (board[i] === 0) {
        powers.push(3 ** cells.length);
        cells.push(i);
      }
    }
    const scores = new Int8Array(3 ** cells.length);
    const search = (side: number, remaining: number, key: number): number => {
      if (scores[key] !== 0) return scores[key];
      let best = -cells.length;
      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        if (board[cell] !== 0) continue;
        board[cell] = side;
        const score = connected(board, size, side) ? remaining : -search(3 - side, remaining - 1, key + side * powers[i]);
        board[cell] = 0;
        best = Math.max(best, score);
        if (best === remaining) break;
      }
      scores[key] = best;
      return best;
    };
    let best = 0, move = -1;
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      board[cell] = player;
      const score = -search(3 - player, empty - 1, player * powers[i]);
      board[cell] = 0;
      if (score > best) { best = score; move = cell; }
    }
    return move;
  }
  if (stones < size - 2) return -1;
  const edges = distances(board, size, player);
  if (edges.best !== 2) return -1;
  for (let i = 0; i < board.length; i++) {
    if (board[i] || edges.start[i] + edges.end[i] - 1 !== 2) continue;
    board[i] = player;
    const after = distances(board, size, player);
    board[i] = 0;
    let replies = 0;
    for (let j = 0; j < board.length; j++) {
      if (j !== i && board[j] === 0 && after.start[j] === 1 && after.end[j] === 1 && ++replies === 2) return i;
    }
  }
  return -1;
}

function connected(board: Int8Array, size: number, player: number): boolean {
  const seen = new Uint8Array(board.length);
  const queue = new Int16Array(board.length);
  let head = 0, tail = 0;
  for (let i = 0; i < size; i++) {
    const cell = player === 1 ? i : i * size;
    if (board[cell] === player) { queue[tail++] = cell; seen[cell] = 1; }
  }
  while (head < tail) {
    const cell = queue[head++], x = Math.floor(cell / size), y = cell % size;
    if (player === 1 ? x === size - 1 : y === size - 1) return true;
    for (let direction = 0; direction < 6; direction++) {
      const nx = x + DX[direction], ny = y + DY[direction];
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      const next = nx * size + ny;
      if (!seen[next] && board[next] === player) { seen[next] = 1; queue[tail++] = next; }
    }
  }
  return false;
}

function apply(board: Int8Array, size: number, move: number, player: number): void {
  if (move === board.length) {
    const opening = board.indexOf(Player.ONE);
    board[opening] = 0;
    board[(opening % size) * size + Math.floor(opening / size)] = Player.TWO;
  } else board[move] = player;
}

function priorities(board: Int8Array, size: number, player: number): Float64Array {
  const own = distances(board, size, player);
  const rival = distances(board, size, 3 - player);
  const result = new Float64Array(board.length);
  for (let i = 0; i < board.length; i++) {
    if (board[i] !== 0) continue;
    const x = Math.floor(i / size), y = i % size;
    const ownSlack = own.start[i] + own.end[i] - 1 - own.best;
    const rivalSlack = rival.start[i] + rival.end[i] - 1 - rival.best;
    const center = 1 - (Math.abs(x - (size - 1) / 2) + Math.abs(y - (size - 1) / 2)) / size;
    result[i] = 1 + Math.max(0, 5 - ownSlack) * 1.5 + Math.max(0, 5 - rivalSlack) + center;
  }
  return result;
}

function distances(board: Int8Array, size: number, player: number): { start: Int32Array; end: Int32Array; best: number } {
  const start = dijkstra(board, size, player, false);
  const end = dijkstra(board, size, player, true);
  let best = INF;
  for (let i = 0; i < size; i++) {
    const cell = player === 1 ? (size - 1) * size + i : i * size + size - 1;
    best = Math.min(best, start[cell]);
  }
  return { start, end, best };
}

function dijkstra(board: Int8Array, size: number, player: number, reverse: boolean): Int32Array {
  const distance = new Int32Array(board.length).fill(INF);
  const visited = new Uint8Array(board.length);
  for (let i = 0; i < size; i++) {
    const cell = player === 1 ? (reverse ? (size - 1) * size + i : i)
      : (reverse ? i * size + size - 1 : i * size);
    if (board[cell] !== 3 - player) distance[cell] = board[cell] === player ? 0 : 1;
  }
  for (let step = 0; step < board.length; step++) {
    let cell = -1;
    for (let i = 0; i < board.length; i++) {
      if (!visited[i] && (cell < 0 || distance[i] < distance[cell])) cell = i;
    }
    if (cell < 0 || distance[cell] >= INF) break;
    visited[cell] = 1;
    const x = Math.floor(cell / size), y = cell % size;
    for (let direction = 0; direction < 6; direction++) {
      const nx = x + DX[direction], ny = y + DY[direction];
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      const next = nx * size + ny;
      const cost = board[next] === player ? 0 : board[next] === 0 ? 1 : INF;
      distance[next] = Math.min(distance[next], distance[cell] + cost);
    }
  }
  return distance;
}
