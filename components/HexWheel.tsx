import { COLOR_PALETTE } from '../Constants';
import playIcon from '../icons/native/play.png';
import settingsIcon from '../icons/native/settings.png';
import replayIcon from '../icons/native/history.png';
import helpIcon from '../icons/native/howtoplay.png';
import accountIcon from '../icons/native/achievements.png';
import onlineIcon from '../icons/native/store.png';
import React, { useEffect, useId, useRef, useState } from 'react';

const icons: Record<string, string> = { play: playIcon, settings: settingsIcon, replay: replayIcon, help: helpIcon, account: accountIcon, online: onlineIcon };

interface Action {
  key: string;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}

interface Props {
  actions: Action[];
}

const sectors = ['play', 'settings', 'online', 'replay', 'help', 'account'];
const colors = [1, 0, 4, 3, 2, 5].map(i => COLOR_PALETTE[i]);

// Degrees per second and degrees per second squared, shared with the Android wheel.
const maxFlingSpeed = 1080;
const flingDeceleration = 320;
const minFlingSpeed = 150;

interface DragState {
  pointerId: number;
  action?: Action;
  centerX: number;
  centerY: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  lastTime: number;
  velocity: number;
  rotation: number;
  moved: boolean;
  touchMoveCancelled: boolean;
}

export const HexWheel: React.FC<Props> = ({ actions }) => {
  const [rotation, setRotation] = useState(0);
  const [settleDuration, setSettleDuration] = useState(0);
  const outlineId = useId();
  const wheel = useRef<HTMLDivElement>(null);
  const rotor = useRef<SVGSVGElement>(null);
  const drag = useRef<DragState | null>(null);
  const releasedAction = useRef<DragState['action']>(undefined);

  useEffect(() => {
    const element = wheel.current;
    if (!element) return;
    // Firefox for Android can pull to refresh despite touch-action on the wheel.
    const preventRefresh = (event: TouchEvent) => {
      if (event.touches.length !== 1 || !event.cancelable) return;
      event.preventDefault();
      if (drag.current) drag.current.touchMoveCancelled = true;
    };
    element.addEventListener('touchmove', preventRefresh, { passive: false });
    return () => element.removeEventListener('touchmove', preventRefresh);
  }, []);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0 || drag.current) return;
    releasedAction.current = undefined;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - bounds.left - bounds.width / 2;
    const y = event.clientY - bounds.top - bounds.height / 2;
    // Catch a spinning wheel at the angle currently on screen.
    const matrix = new DOMMatrix(getComputedStyle(rotor.current!).transform);
    const angle = Math.atan2(matrix.b, matrix.a) * 180 / Math.PI;
    const key = (event.target as Element).closest('[data-action]')?.getAttribute('data-action');
    const action = actions.find(item => item.key === key && !item.disabled);
    drag.current = { action, centerX: bounds.left + bounds.width / 2, centerY: bounds.top + bounds.height / 2,
      pointerId: event.pointerId, startX: x, startY: y, lastX: x, lastY: y,
      lastTime: event.timeStamp, rotation: angle, velocity: 0, moved: false, touchMoveCancelled: false };
    setSettleDuration(0);
    setRotation(angle);
    (event.target as Element).setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - current.centerX;
    const y = event.clientY - current.centerY;
    if (!current.moved && Math.hypot(x - current.startX, y - current.startY) <= 10) return;
    current.moved = true;
    event.currentTarget.dataset.dragging = 'true';
    const dx = x - current.lastX, dy = y - current.lastY;
    const lengthSquared = dx * dx + dy * dy;
    if (!lengthSquared) return;
    // Ignore the entire chord when it crosses the hub, even if samples skip over its center.
    const t = Math.max(0, Math.min(1, -(current.lastX * dx + current.lastY * dy) / lengthSquared));
    const distance = Math.hypot(current.lastX + t * dx, current.lastY + t * dy);
    const elapsed = event.timeStamp - current.lastTime;
    if (distance > Math.min(bounds.width, bounds.height) * .15) {
      const delta = Math.atan2(current.lastX * y - current.lastY * x,
        current.lastX * x + current.lastY * y) * 180 / Math.PI;
      current.rotation += delta;
      if (elapsed > 0) {
        const speed = Math.max(-maxFlingSpeed, Math.min(maxFlingSpeed, delta * 1000 / elapsed));
        current.velocity = current.velocity === 0 ? speed
          : speed + (current.velocity - speed) * Math.exp(-elapsed / 32);
      }
      setRotation(current.rotation);
    } else {
      current.velocity = 0;
    }
    current.lastX = x;
    current.lastY = y;
    current.lastTime = event.timeStamp;
  };

  const settle = (event: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (!cancelled) onPointerMove(event);
    delete event.currentTarget.dataset.dragging;
    const age = event.timeStamp - current.lastTime;
    const speed = cancelled ? 0 : current.velocity * Math.max(0, Math.min(1, (120 - age) / 88));
    const fling = Math.abs(speed) >= minFlingSpeed;
    const travel = fling ? speed * Math.abs(speed) / (2 * flingDeceleration) : 0;
    const destination = Math.round((current.rotation + travel) / 60) * 60;
    // A quadratic ease-out travels at twice its average speed on release and ends at rest.
    setSettleDuration(fling ? 2000 * Math.abs((destination - current.rotation) / speed) : 220);
    setRotation(destination);
    drag.current = null;
    if (!cancelled && !current.moved) {
      // Cancelling touchmove can suppress the browser click even for a small tap jitter.
      if (current.touchMoveCancelled) current.action?.onClick();
      else releasedAction.current = current.action;
    }
  };

  return <div ref={wheel} className="hex-wheel" aria-label="Main actions"
    onPointerDown={onPointerDown} onPointerMove={onPointerMove}
    onPointerUp={event => settle(event, false)} onPointerCancel={event => settle(event, true)}
    onClick={event => {
      if (!event.detail) return;
      const action = releasedAction.current;
      releasedAction.current = undefined;
      action?.onClick();
    }}
    onLostPointerCapture={event => settle(event, true)}>
    <svg ref={rotor} className="hex-wheel-art" viewBox="-150 -140 300 280"
      style={{ transform: `rotate(${rotation}deg)`, transitionDuration: `${settleDuration}ms` }}>
      <defs>
        <clipPath id={outlineId}>
          <path d="M-75 -129.904H75L150 0 75 129.904H-75L-150 0Z" />
        </clipPath>
      </defs>
      {/* Overscan the colored bands and antialias the perimeter once for all six sectors. */}
      <g className="hex-wheel-face" clipPath={`url(#${outlineId})`} shapeRendering="geometricPrecision">
        <path d="M-61 -105H61L122 0 61 105H-61L-122 0Z" fill="#f1f1f1" />
        {actions.map(action => {
          const index = sectors.indexOf(action.key);
          return <g key={action.key} data-action={action.key} className={`wheel-sector hex-wheel-${action.key}`}
            transform={`rotate(${index * 60})`} role="button" aria-label={action.label}
            aria-disabled={action.disabled || undefined} tabIndex={action.disabled ? -1 : 0}
            onClick={event => { if (!event.detail && !action.disabled) action.onClick(); }}
            onKeyDown={event => {
              if (event.key === ' ' || event.key === 'Enter') {
                event.preventDefault();
                if (!event.repeat && !action.disabled) action.onClick();
              }
            }}>
            <path className="wheel-wedge" d="M0 0L-62 -107H62Z" />
            <path d="M0 0L-60.56 -104.904" stroke="#d0d0d0" strokeWidth=".8" />
            <path d="M-78 -134H78L60.9 -104.904H-60.9Z" fill={colors[index]} />
            <text x="0" y="-115" textAnchor="middle">{action.label}</text>
            <image href={icons[action.key]} x="-17" y="-82" width="34" height="34" />
          </g>;
        })}
        <circle r="40" fill="#f1f1f1" />
      </g>
    </svg>
    <span className="hex-wheel-center" aria-hidden="true">Hex</span>
  </div>;
};
