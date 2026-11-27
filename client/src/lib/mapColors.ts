// Paleta barev map. V datech je jen klíč; tady jsou skutečné barvy (čára/rámeček a jemná výplň).
import type { EntityKind, MapColor } from '../../../shared/src/index.ts';

export const MAP_PALETTE: Record<MapColor, { stroke: string; soft: string; label: string }> = {
  gray: { stroke: '#6b7280', soft: '#eef0f3', label: 'Gray' },
  red: { stroke: '#c43d3d', soft: '#fbeaea', label: 'Red' },
  orange: { stroke: '#c8692c', soft: '#fbeee4', label: 'Orange' },
  yellow: { stroke: '#b7911f', soft: '#fff8d6', label: 'Yellow' },
  green: { stroke: '#2f8a57', soft: '#e6f4ec', label: 'Green' },
  teal: { stroke: '#2b8a8a', soft: '#e2f3f3', label: 'Teal' },
  blue: { stroke: '#3b6fb6', soft: '#e7eef9', label: 'Blue' },
  purple: { stroke: '#7a4fb5', soft: '#f0eaf8', label: 'Purple' },
};

// Výchozí barva karty podle druhu objektu (odpovídá --kind-* v global.scss).
const KIND_DEFAULT: Record<EntityKind, MapColor> = {
  character: 'orange',
  enemyType: 'red',
  place: 'green',
  route: 'teal',
  item: 'yellow',
  faction: 'purple',
  area: 'blue',
  level: 'blue',
  scene: 'gray',
  event: 'purple',
  idea: 'yellow',
};

export function entityColor(kind: EntityKind, color: MapColor | null) {
  return MAP_PALETTE[color ?? KIND_DEFAULT[kind]];
}

export const DEFAULT_LINE = '#8b94a3';

export function lineColor(color: MapColor | null): string {
  return color ? MAP_PALETTE[color].stroke : DEFAULT_LINE;
}
