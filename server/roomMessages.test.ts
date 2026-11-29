import { expect, it } from 'vitest';
import { describeRoomChange, roomChangeMessage } from './roomMessages';

it('describes room changes from current and older clients', () => {
  expect(roomChangeMessage('Alice changed the rules: timerTotal3600, timerInc 1, boardSize 9.', 'Alice'))
    .toBe('Alice set the clock to 1 hour per player and added 1 second after each move and set the board to 9 × 9.');
  expect(roomChangeMessage('Bob changed the rules: color2 #ec4899, private 0.', 'Bob'))
    .toBe('Bob chose rose and made the room public.');
  expect(roomChangeMessage('Bob made the room private.', 'Bob')).toBe('Bob made the room private.');
  expect(roomChangeMessage(undefined, 'Bob')).toBe('Bob updated the game rules.');
  expect(describeRoomChange('timerTotal', 0)).toBe('turned off the clock');
  expect(describeRoomChange('timerInc', 0)).toBe('removed the time bonus');
  expect(describeRoomChange('scored', '0')).toBe('made the game unrated');
});
