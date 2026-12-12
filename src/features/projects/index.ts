export { downloadProjectFile, downloadRawRecord, readProjectFile } from "./adapters/project-file";
export {
  DEFAULT_CHIP_COLOR,
  EMPTY_CIRCUIT,
  newChip,
  piece,
  pinDef,
  pinPiece,
  projectWith,
  wire,
} from "./domain/builders";
export {
  deleteChip,
  fileChip,
  normalizeTags,
  setStarred,
  setTags,
  type CatalogError,
} from "./domain/chip-catalog";
export { chipsUsing, findChip, replaceChip } from "./domain/chips";
export { copyProject, type CopyError } from "./domain/copy";
export { canPlace, containsChip, type PlaceError } from "./domain/containment";
export { createDemoProject } from "./domain/demo";
export { importErrorMessage, type ImportError } from "./domain/errors";
export {
  createFolder,
  deleteFolder,
  folderPath,
  isWithin,
  moveFolder,
  renameFolder,
  type FolderError,
} from "./domain/folders";
export {
  CURRENT_FORMAT_VERSION,
  MAX_IMPORT_BYTES,
  ProjectFileSchema,
  parseProjectFile,
  parseStoredProject,
  serializeProject,
  serializeStoredProject,
} from "./domain/format";
export {
  defaultChain,
  migrateToCurrent,
  type Migration,
  type MigrationChain,
} from "./domain/migrations";
export { isMemoryUnlocked, unlockMemory } from "./domain/memory-unlock";
export { isHexColor, WIRE_COLORS, type WireColor } from "./domain/model";
export {
  MEMORY_PIN,
  memoryAddressWidth,
  memoryPins,
  type MemoryPartKind,
  type MemoryPin,
} from "./domain/memory-pins";
export { endpointInfo, pinKeys, type EndpointInfo, type PinRole } from "./domain/pins";
export {
  applySavedVersion,
  planSave,
  type SaveEffect,
  type SaveError,
  type SavePlan,
} from "./domain/save-cascade";
export {
  circuitsMatch,
  hasUnsavedChanges,
  unsavedState,
  type UnsavedState,
} from "./domain/unsaved";
export {
  checkConnection,
  findInvalidWire,
  type Connection,
  type ConnectionError,
} from "./domain/wiring";
export type {
  BitWidth,
  BusWidth,
  Chip,
  ChipInstance,
  Circuit,
  Folder,
  InstanceKind,
  PinDef,
  PinDirection,
  PinKey,
  PinRef,
  Point,
  ProbeTag,
  Project,
  Wire,
} from "./domain/model";
