
import { COLOR_PALETTE, COLOR_NAMES } from '../Constants';
import React, { useId } from 'react';

interface ColorPickerProps {
  /** Array of colors to display. Expected to have at least 7 colors for the default layout. */
  availableColors: readonly string[];
  /** The currently selected color. */
  selectedColor: string;
  /** A color that should be disabled (e.g., selected by the other player). */
  disabledColor?: string | null;
  /** Callback function triggered when a color is selected. */
  onColorSelect: (color: string) => void;
  /** Optional size for the color picker. 'sm' is smaller, 'md' is larger. */
  size?: 'sm' | 'md';
}

/**
 * `ColorPicker` is a component that displays a selection of colors
 * arranged in a 2-3-2 hexagonal grid pattern with small spacing between them.
 * It allows users to pick a color, with visual states for selected,
 * disabled (e.g., taken by another player), and available colors.
 * The fill and selection stroke share a single hexagonal path.
 */
const ColorPicker: React.FC<ColorPickerProps> = ({
  availableColors,
  selectedColor,
  disabledColor,
  onColorSelect,
  size = 'sm', // Default to small size
}) => {
  const hatchId = useId();
  // Define dimensions based on the size prop.
  const baseHeightPx = size === 'sm' ? 30 : 40;
  const hexHeightStyle = `${baseHeightPx}px`;
  const hexWidthStyle = `${Math.round(baseHeightPx * (Math.sqrt(3) / 2))}px`;

  const colorsToDisplay = [...availableColors.slice(0, 7)];
  while (colorsToDisplay.length < 7) {
    colorsToDisplay.push('#E5E7EB'); // A light gray placeholder
  }

  const H_NUM = baseHeightPx; // Full height of one hexagon
  const W_NUM = parseFloat(hexWidthStyle); // Full width of one hexagon
  
  const SPACING_AMOUNT_PX = size === 'sm' ? 1.5 : 2; // Visual spacing between hex edges

  // Adjust distances for effective center-to-center spacing including the visual gap
  const HEX_OUTER_WIDTH_WITH_SPACING_EFFECT = W_NUM + SPACING_AMOUNT_PX / Math.sin(Math.PI / 3); // Effective width considering spacing for layout
  const HEX_OUTER_HEIGHT_WITH_SPACING_EFFECT = H_NUM + SPACING_AMOUNT_PX;                       // Effective height

  // Horizontal distance between centers of adjacent hexes in the same row
  const HDIST_ROW_ADJACENT_CENTER = HEX_OUTER_WIDTH_WITH_SPACING_EFFECT;
  // Horizontal offset for centers of staggered hexes
  const HDIST_STAGGER_CENTER = HDIST_ROW_ADJACENT_CENTER / 2;
  // Vertical distance between centerlines of adjacent rows
  const VDIST_ROW_CENTER = (HEX_OUTER_HEIGHT_WITH_SPACING_EFFECT * 0.75);


  const hexPositions = [
    // Top Row (2)
    { x: -HDIST_STAGGER_CENTER, y: -VDIST_ROW_CENTER }, // Top-Left
    { x: HDIST_STAGGER_CENTER,  y: -VDIST_ROW_CENTER }, // Top-Right
    // Middle Row (3)
    { x: -HDIST_ROW_ADJACENT_CENTER, y: 0 },            // Middle-Left
    { x: 0,                          y: 0 },            // Middle-Center
    { x: HDIST_ROW_ADJACENT_CENTER,  y: 0 },            // Middle-Right
    // Bottom Row (2)
    { x: -HDIST_STAGGER_CENTER, y: VDIST_ROW_CENTER },  // Bottom-Left
    { x: HDIST_STAGGER_CENTER,  y: VDIST_ROW_CENTER },  // Bottom-Right
  ];
  
  const containerWidth = 3 * W_NUM + 2 * SPACING_AMOUNT_PX;
  const containerHeight = 2 * VDIST_ROW_CENTER + H_NUM;

  return (
    <div
      className="relative"
      style={{
        width: `${containerWidth}px`,
        height: `${containerHeight}px`,
      }}
      role="radiogroup"
      aria-label="Color picker"
    >
      {colorsToDisplay.map((color, index) => {
        const isSelected = color === selectedColor;
        const isDisabled = color === disabledColor;
        const patternId = `${hatchId}-${index}`;
        const position = hexPositions[index]; 

        if (!position) return null; 

        return (
          <button
            key={`color-hex-${index}`}
            type="button"
            onClick={() => !isDisabled && onColorSelect(color)}
            disabled={isDisabled}
            className={`color-swatch absolute ${isDisabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
            style={{
              color,
              width: hexWidthStyle,
              height: hexHeightStyle,
              top: `calc(50% + ${position.y}px)`, 
              left: `calc(50% + ${position.x}px)`, 
              transform: 'translate(-50%, -50%)', 
            }}
            aria-label={`Select color ${COLOR_NAMES[COLOR_PALETTE.findIndex(entry => entry === color)] || color}${isSelected ? ' (selected)' : ''}${isDisabled ? ' (unavailable)' : ''}`}
            aria-checked={isSelected}
            role="radio"
          >
            <svg aria-hidden="true" className="block h-full w-full" viewBox="0 0 26 30">
              {isDisabled && (
                <defs>
                  <pattern id={patternId} width="5" height="5" patternUnits="userSpaceOnUse"
                    patternTransform="rotate(45)" stroke="none">
                    <rect width="5" height="5" fill="currentColor" />
                    <rect width="1.8" height="5" fill="black" fillOpacity="0.55" />
                  </pattern>
                </defs>
              )}
              <polygon points="13,1.5 24.7,8.25 24.7,21.75 13,28.5 1.3,21.75 1.3,8.25"
                fill={isDisabled ? `url(#${patternId})` : 'currentColor'} strokeWidth="2.6" />
            </svg>
          </button>
        );
      })}
    </div>
  );
};

export default ColorPicker;
