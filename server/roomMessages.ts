import { COLOR_NAMES, COLOR_PALETTE, migratePlayerColor } from '../Constants';

function duration(seconds: number): string {
  const [size, unit] = seconds % 3600 === 0 ? [3600, 'hour'] as const
    : seconds % 60 === 0 ? [60, 'minute'] as const : [1, 'second'] as const;
  const amount = seconds / size;
  return `${amount} ${unit}${amount === 1 ? '' : 's'}`;
}

export function describeRoomChange(key: string, value: number | string): string {
  switch (key) {
    case 'boardSize': return `set the board to ${value} × ${value}`;
    case 'timerTotal': return Number(value) ? `set the clock to ${duration(Number(value))} per player` : 'turned off the clock';
    case 'timerInc': return Number(value) ? `added ${duration(Number(value))} after each move` : 'removed the time bonus';
    case 'scored': return value === '1' ? 'made the game rated' : 'made the game unrated';
    case 'private': return value === '1' ? 'made the room private' : 'made the room public';
    case 'color1': case 'color2': {
      const color = COLOR_NAMES[COLOR_PALETTE.findIndex(c => c === migratePlayerColor(String(value)))];
      return color ? `chose ${color}` : '';
    }
    default: return '';
  }
}

// Older clients stored a comma-separated list of option keys and values in room history.
export function roomChangeMessage(data: string | undefined, player: string): string {
  const fallback = `${player} updated the game rules.`;
  if (!data) return fallback;
  const legacy = data.match(/^(.+) changed the rules:\s*(.+?)\.?$/);
  if (!legacy) return data;
  const changes = legacy[2].split(/,\s*/).map(item => {
    const pair = item.match(/^(boardSize|timerTotal|timerInc|color[12]|scored|private)\s*(#[0-9a-fA-F]{6}|\d+)$/);
    return pair && describeRoomChange(pair[1], pair[2]);
  });
  if (changes.some(Boolean)) return `${legacy[1]} ${changes.filter(Boolean).join(' and ')}.`;
  return /timerTotal|timerInc|boardSize|color[12]/.test(legacy[2]) ? fallback : data;
}
