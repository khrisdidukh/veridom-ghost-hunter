export const PAGE_WIDTH: number;
export const PAGE_HEIGHT: number;
export const PT_PER_M: number;

export interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Wall {
  id: string;
  /** "h" runs along x at y = `at`; "v" runs along y at x = `at`. */
  orient: "h" | "v";
  at: number;
  from: number;
  to: number;
  thickness: number;
}

export type Swing = "up" | "down" | "left" | "right";

export interface Opening {
  id: string;
  kind: "door" | "window";
  wall: "h" | "v";
  at: number;
  from: number;
  to: number;
  /** Doors only: which end of the opening carries the hinge. */
  hinge?: "from" | "to";
  /** Doors only: the side the leaf swings towards. */
  swing?: Swing;
}

export interface Socket {
  id: string;
  areaId: string;
  edge: "north" | "south" | "east" | "west";
  x: number;
  y: number;
}

export interface LayoutArea {
  areaId: string;
  label: string;
  shortLabel: string;
  fillColour: string;
  rectDef: [number, number, number, number];
  plannedWork?: string;
}

export interface LayoutSheet {
  sheetId: string;
  sheetNumber: string;
  title: string;
  pdfFileName: string;
  /** "plan" draws doors and windows in ink; "electrical" is grey with sockets. */
  drawing: "plan" | "electrical";
  areas: LayoutArea[];
}

export interface CheckResult {
  ok: boolean;
  offenders: string[];
}

export const OUTLINE: Box;
export const INNER_FACE: Box;
export const WALLS: Wall[];
export const DOORS: Opening[];
export const WINDOWS: Opening[];
export const OPENINGS: Opening[];
export const SOCKETS: Socket[];
export const DIMENSION: { y: number; from: number; to: number; label: string };
export const TITLE_BLOCK: {
  notice: string;
  projectName: string;
  scale: string;
  date: string;
  strip: { x1: number; x2: number; y1: number; y2: number };
  cellEdges: number[];
};
export const NORTH_ARROW: { cx: number; cy: number; r: number };
export const SOCKET_LEGEND: string;
export const SHEETS: LayoutSheet[];

export function wallRect(wall: Wall): Rect;
export function areaRect(area: LayoutArea): Rect;
export function swingBox(opening: Opening): Box;
export function doorGeometry(door: Opening): {
  hinge: { x: number; y: number };
  end: { x: number; y: number };
  tip: { x: number; y: number };
  radius: number;
};
export function dimensionLabel(from: number, to: number): string;

export function validateOpenings(walls: Wall[], openings: Opening[]): CheckResult;
export function openingsInsideOutline(openings: Opening[], outline: Box): CheckResult;
export function areasInsideOutline(areas: LayoutArea[], face: Box): CheckResult;
export function areasDisjoint(areas: LayoutArea[]): CheckResult;
export function areasClearOfWalls(areas: LayoutArea[], walls: Wall[]): CheckResult;
export function socketsOnWall(sockets: Socket[], areas: LayoutArea[]): CheckResult;

export function planSheetsForJson(): Array<{
  sheetId: string;
  sheetNumber: string;
  title: string;
  pdfFileName: string;
  areas: Array<{
    areaId: string;
    label: string;
    shortLabel: string;
    polygon: Array<{ x: number; y: number }>;
    fillColour: string;
    plannedWork?: string;
  }>;
}>;
