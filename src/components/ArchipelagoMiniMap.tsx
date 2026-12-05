import { useState } from 'react';
import { ARCHIPELAGO_ISLANDS, IslandBlueprint } from '../game/types';

const CHART_IMAGE_SRC = '/src/assets/images/archipelago_compass_chart_1796466816373.jpg';

const VIEW_SIZE = 240;
const CENTER = VIEW_SIZE / 2;
const WORLD_EXTENT = 178;

interface ArchipelagoMiniMapProps {
  discoveredIds: Set<string>;
  conqueredFortIds: Set<string>;
  highlightedIslandId?: string | null;
  onHighlightIsland?: (id: string | null) => void;
  compact?: boolean;
}

const SHORT_LABELS: Record<string, string> = {
  redrock: 'Kızıl Kaya',
  emerald: 'Zümrüt Koyu',
  skull: 'Kafatası',
  merchant: 'Tüccar Koyu',
};

const ISLAND_SILHOUETTES: Record<string, string> = {
  redrock: 'M -13,-5 C -10,-12 2,-13 11,-7 C 16,-2 13,9 5,12 C -4,14 -15,8 -13,-5 Z',
  emerald: 'M -12,-7 C -3,-13 9,-11 13,-3 C 15,4 9,11 1,10 C -3,9 -2,4 -7,5 C -13,6 -16,-1 -12,-7 Z',
  skull: 'M -11,-9 C -2,-14 10,-10 14,-2 C 16,6 9,14 0,13 C -9,12 -16,5 -14,-3 C -13,-6 -12,-8 -11,-9 Z',
  merchant: 'M -11,-3 C -8,-10 3,-11 9,-5 C 12,0 9,8 2,9 C -5,10 -13,4 -11,-3 Z',
};

function projectIsland(isl: IslandBlueprint): { cx: number; cy: number } {
  return {
    cx: CENTER + (isl.x / WORLD_EXTENT) * 100,
    cy: CENTER + (isl.z / WORLD_EXTENT) * 100,
  };
}

export function ArchipelagoMiniMap({
  discoveredIds,
  conqueredFortIds,
  highlightedIslandId = null,
  onHighlightIsland,
  compact = false,
}: ArchipelagoMiniMapProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="flex flex-col">
      <div
        className={`relative aspect-square w-full overflow-hidden rounded-xl border border-[#D4A847]/40 bg-[#09131F] shadow-[inset_0_0_24px_rgba(0,0,0,0.65)] ${
          compact ? 'max-w-[196px]' : 'max-w-[232px]'
        } mx-auto sm:mx-0`}
      >
        {/* Static Stylized Compass Sea-Chart Artwork */}
        {!imgFailed ? (
          <img
            src={CHART_IMAGE_SRC}
            alt="Karayip Takımadası pusula temalı deniz haritası"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover opacity-90 select-none"
          />
        ) : (
          <div
            aria-hidden="true"
            className="h-full w-full bg-[radial-gradient(circle_at_center,#14263B_0%,#09131F_75%)]"
          />
        )}

        {/* Subtle Edge Vignette for Marker Contrast */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_42%,rgba(7,17,28,0.58)_100%)]"
        />

        {/* Cartographic Coordinate Overlay (Islands, Forts, Navigation Routes) */}
        <svg
          viewBox={`0 0 ${VIEW_SIZE} ${VIEW_SIZE}`}
          role="img"
          aria-label="Keşfedilen adalar ve fethedilen kaleler mini haritası"
          className="absolute inset-0 h-full w-full"
        >
          {/* Fallback Compass Rose if image fails */}
          {imgFailed && (
            <g opacity="0.45" stroke="#D4A847" fill="none">
              <circle cx={CENTER} cy={CENTER} r="36" strokeWidth="1" />
              <circle cx={CENTER} cy={CENTER} r="82" strokeWidth="0.6" strokeDasharray="3 4" />
              <line x1={CENTER} y1="16" x2={CENTER} y2="224" strokeWidth="0.7" />
              <line x1="16" y1={CENTER} x2="224" y2={CENTER} strokeWidth="0.7" />
              <polygon
                points="120,76 127,113 164,120 127,127 120,164 113,127 76,120 113,113"
                fill="#D4A847"
                fillOpacity="0.18"
                strokeWidth="1"
              />
            </g>
          )}

          {/* Outer Brass Cartographic Frame & Corner Ticks */}
          <rect
            x="6"
            y="6"
            width={VIEW_SIZE - 12}
            height={VIEW_SIZE - 12}
            rx="8"
            fill="none"
            stroke="#D4A847"
            strokeOpacity="0.38"
            strokeWidth="1"
          />
          <circle
            cx={CENTER}
            cy={CENTER}
            r="96"
            fill="none"
            stroke="#D4A847"
            strokeOpacity="0.16"
            strokeWidth="0.75"
            strokeDasharray="2 4"
          />

          {/* Subtle Dashed Sea Routes from Center Compass to Discovered Islands */}
          {ARCHIPELAGO_ISLANDS.map((isl) => {
            const isDiscovered = discoveredIds.has(isl.id);
            if (!isDiscovered) return null;
            const isConquered = isl.hasFort && conqueredFortIds.has(isl.id);
            const { cx, cy } = projectIsland(isl);
            const dx = cx - CENTER;
            const dy = cy - CENTER;
            const dist = Math.hypot(dx, dy) || 1;
            const startX = CENTER + (dx / dist) * 34;
            const startY = CENTER + (dy / dist) * 34;
            const endX = cx - (dx / dist) * 16;
            const endY = cy - (dy / dist) * 16;

            return (
              <line
                key={`route-${isl.id}`}
                x1={startX}
                y1={startY}
                x2={endX}
                y2={endY}
                stroke={isConquered ? '#2EB872' : '#D4A847'}
                strokeOpacity={isConquered ? '0.62' : '0.35'}
                strokeWidth={isConquered ? '1.25' : '0.9'}
                strokeDasharray="3 3"
              />
            );
          })}

          {/* Island Silhouettes, Status Markers & Labels */}
          {ARCHIPELAGO_ISLANDS.map((isl) => {
            const isDiscovered = discoveredIds.has(isl.id);
            const isConquered = isl.hasFort && conqueredFortIds.has(isl.id);
            const isHighlighted = highlightedIslandId === isl.id;
            const { cx, cy } = projectIsland(isl);
            const labelY = cy < CENTER ? 25 : -19;
            const shortName = SHORT_LABELS[isl.id] ?? isl.name;
            const silhouette = ISLAND_SILHOUETTES[isl.id] ?? ISLAND_SILHOUETTES.redrock;

            const statusTitle = !isDiscovered
              ? 'Keşfedilmemiş Ada (Siste gizli)'
              : isl.hasFort
                ? isConquered
                  ? `${isl.name} — Fethedilen Kale`
                  : `${isl.name} — Düşman Kalesi`
                : `${isl.name} — Keşfedilen Doğal Koy`;

            return (
              <g
                key={isl.id}
                transform={`translate(${cx}, ${cy})`}
                onMouseEnter={() => onHighlightIsland?.(isl.id)}
                onMouseLeave={() => onHighlightIsland?.(null)}
                className="cursor-pointer"
              >
                <title>{statusTitle}</title>

                {/* Highlight Ring when hovered in list or map */}
                {isHighlighted && (
                  <circle
                    cx="0"
                    cy="0"
                    r="21"
                    fill="none"
                    stroke="#F3E7CC"
                    strokeOpacity="0.85"
                    strokeWidth="1.25"
                    strokeDasharray="3 2"
                  />
                )}

                {!isDiscovered ? (
                  /* Uncharted Fog Marker */
                  <g>
                    <circle
                      cx="0"
                      cy="0"
                      r="13"
                      fill="#07111C"
                      fillOpacity="0.68"
                      stroke="#8FA3B8"
                      strokeOpacity="0.55"
                      strokeWidth="1.15"
                      strokeDasharray="3 2.5"
                    />
                    <text
                      x="0"
                      y="3.5"
                      textAnchor="middle"
                      fill="#8FA3B8"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="Cinzel, Georgia, serif"
                    >
                      ?
                    </text>
                  </g>
                ) : (
                  /* Discovered Island Landmass + Cartographic Icon */
                  <g>
                    {/* Shallow Reef Aura */}
                    <circle
                      cx="0"
                      cy="0"
                      r="17"
                      fill={
                        isConquered ? '#2EB872' : isl.hasFort ? '#E04F5F' : '#38BDF8'
                      }
                      fillOpacity="0.16"
                    />

                    {/* Stylized Island Landmass Silhouette */}
                    <path
                      d={silhouette}
                      fill={isConquered ? '#1B3A2C' : isl.hasFort ? '#3A251B' : '#263329'}
                      stroke={
                        isConquered ? '#2EB872' : isl.hasFort ? '#D4A847' : '#38BDF8'
                      }
                      strokeWidth="1.3"
                    />

                    {/* Marker Emblem: Conquered Flag / Enemy Fort Bastion / Cove Star */}
                    {isConquered ? (
                      <g transform="translate(0, -1)">
                        <line
                          x1="-3"
                          y1="6"
                          x2="-3"
                          y2="-9"
                          stroke="#F3E7CC"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                        />
                        <path
                          d="M -2.2,-8.5 L 8,-5 L -2.2,-1.2 Z"
                          fill="#2EB872"
                          stroke="#07111C"
                          strokeWidth="0.6"
                        />
                        <circle cx="-3" cy="-9.5" r="1.4" fill="#D4A847" />
                      </g>
                    ) : isl.hasFort ? (
                      <g>
                        {/* Enemy Fortress Bastion Emblem */}
                        <path
                          d="M -5.5,5 L -5.5,-3.5 L -3.2,-3.5 L -3.2,-1.5 L -1,-1.5 L -1,-3.5 L 1,-3.5 L 1,-1.5 L 3.2,-1.5 L 3.2,-3.5 L 5.5,-3.5 L 5.5,5 Z"
                          fill="#E04F5F"
                          stroke="#07111C"
                          strokeWidth="0.9"
                        />
                        <rect x="-1.4" y="1" width="2.8" height="4" fill="#07111C" rx="0.6" />
                      </g>
                    ) : (
                      <g>
                        {/* Discovered Natural Cove Diamond Star */}
                        <polygon
                          points="0,-6.5 2,-2 6.5,0 2,2 0,6.5 -2,2 -6.5,0 -2,-2"
                          fill="#38BDF8"
                          stroke="#07111C"
                          strokeWidth="0.85"
                        />
                      </g>
                    )}

                    {/* High-Contrast Mini Label */}
                    <g transform={`translate(0, ${labelY})`}>
                      <rect
                        x="-32"
                        y="-7.5"
                        width="64"
                        height="13"
                        rx="3.5"
                        fill="#07111C"
                        fillOpacity="0.88"
                        stroke={
                          isConquered ? '#2EB872' : isl.hasFort ? '#D4A847' : '#38BDF8'
                        }
                        strokeOpacity="0.45"
                        strokeWidth="0.7"
                      />
                      <text
                        x="0"
                        y="1.8"
                        textAnchor="middle"
                        fill="#F3E7CC"
                        fontSize="7.4"
                        fontWeight="700"
                        fontFamily="Plus Jakarta Sans, sans-serif"
                      >
                        {shortName}
                      </text>
                    </g>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Compact Unboxed Cartographic Legend */}
      <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] text-[#8FA3B8] sm:justify-start">
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <svg viewBox="0 0 12 12" className="h-2.5 w-2.5 shrink-0" aria-hidden="true">
            <line x1="2.5" y1="10.5" x2="2.5" y2="1.5" stroke="#F3E7CC" strokeWidth="1.4" />
            <path d="M 3,2 L 10.5,4.5 L 3,7 Z" fill="#2EB872" />
          </svg>
          <span>Fethedilen Kale</span>
        </span>
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <svg viewBox="0 0 12 12" className="h-2.5 w-2.5 shrink-0" aria-hidden="true">
            <path
              d="M 1.5,10 L 1.5,3.5 L 3.8,3.5 L 3.8,5 L 5,5 L 5,3.5 L 7,3.5 L 7,5 L 8.2,5 L 8.2,3.5 L 10.5,3.5 L 10.5,10 Z"
              fill="#E04F5F"
            />
          </svg>
          <span>Düşman Kalesi</span>
        </span>
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <svg viewBox="0 0 12 12" className="h-2.5 w-2.5 shrink-0" aria-hidden="true">
            <polygon points="6,1 7.6,4.4 11,6 7.6,7.6 6,11 4.4,7.6 1,6 4.4,4.4" fill="#38BDF8" />
          </svg>
          <span>Keşfedilen Koy</span>
        </span>
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <svg viewBox="0 0 12 12" className="h-2.5 w-2.5 shrink-0" aria-hidden="true">
            <circle
              cx="6"
              cy="6"
              r="4.5"
              fill="none"
              stroke="#8FA3B8"
              strokeWidth="1.2"
              strokeDasharray="2 1.5"
            />
          </svg>
          <span>Keşfedilmemiş</span>
        </span>
      </div>
    </div>
  );
}
