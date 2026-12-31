import React from 'react';

interface CraneProps {
  className?: string;
  color?: string;
  wingDelay?: string;
}

/** Exact origami crane geometry from OurSky index.html & reasons.html */
export const OrigamiCraneSvg: React.FC<CraneProps> = ({
  className = '',
  color = 'currentColor',
  wingDelay,
}) => (
  <svg
    viewBox="-26 -24 60 48"
    className={className}
    aria-hidden="true"
    style={{ overflow: 'visible' }}
  >
    <g
      className="crane-wing"
      style={wingDelay ? { animationDelay: wingDelay } : undefined}
    >
      <polygon points="-22,0 -6,-5 10,-3 26,0 10,3 -6,5" fill={color} />
    </g>
    <polygon points="-2,-3 4,-20 14,-4" fill={color} />
    <polygon points="-2,3 4,20 14,4" fill={color} />
  </svg>
);

interface PlantProps {
  stage: 0 | 1 | 2 | 3 | 4;
  color?: string;
  className?: string;
  stageUp?: boolean;
}

const STEM_HEIGHTS = [0, 10, 18, 26, 26] as const;
const LEAF_COUNTS = [0, 1, 2, 3, 3] as const;
const PETAL_ANGLES = [0, 72, 144, 216, 288] as const;

/** Exact procedural blooming plant geometry (stages 0-4) from OurSky checkin.html & index.html */
export const GrowingPlantSvg: React.FC<PlantProps> = ({
  stage,
  color = '#f0c169',
  className = '',
  stageUp = false,
}) => {
  const clamped = Math.max(0, Math.min(4, stage)) as 0 | 1 | 2 | 3 | 4;
  const h = STEM_HEIGHTS[clamped];
  const leafCount = LEAF_COUNTS[clamped];

  return (
    <svg
      viewBox="-20 -42 40 48"
      className={`plant-svg ${stageUp ? 'stage-up' : ''} ${className}`}
      style={{ color }}
      aria-hidden="true"
    >
      <ellipse className="soil" cx="0" cy="2" rx="15" ry="4" fill="rgba(245,242,251,0.45)" />

      {clamped === 0 ? (
        <circle className="seed" cx="0" cy="0" r="1.8" fill={color} />
      ) : (
        <>
          <line
            className="stem"
            x1="0"
            y1="0"
            x2="0"
            y2={-h}
            stroke={color}
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
          />

          {Array.from({ length: leafCount }).map((_, i) => {
            const t = (i + 1) / (leafCount + 1);
            const y = -h * t;
            const side = i % 2 === 0 ? 1 : -1;
            const lx = side * 6;
            const rot = side * 35;
            return (
              <ellipse
                key={i}
                className="leaf"
                cx={lx}
                cy={y}
                rx="6"
                ry="2.6"
                fill={color}
                transform={`rotate(${rot} ${lx} ${y})`}
              />
            );
          })}

          {clamped === 3 && (
            <ellipse className="bud" cx="0" cy={-h - 3} rx="3" ry="4.5" fill={color} />
          )}

          {clamped === 4 && (
            <>
              {PETAL_ANGLES.map((angle) => (
                <ellipse
                  key={angle}
                  className="petal"
                  cx="0"
                  cy={-h - 8}
                  rx="4"
                  ry="7"
                  fill={color}
                  transform={`rotate(${angle} 0 ${-h})`}
                />
              ))}
              <circle className="flower-center" cx="0" cy={-h} r="3.2" fill={color} />
            </>
          )}
        </>
      )}
    </svg>
  );
};
