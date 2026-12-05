/**
 * Shared building blocks for web tools. Import from here:
 *
 *   import { Button, Card, FileDrop, downloadBlob } from '../../components/ui';
 *
 * Keep these generic (no tool-specific logic); tool-only components live in the tool's folder.
 */
export { Button, type ButtonVariant } from './Button';
export { buttonClass, focusRing } from './buttonStyles';
export { Card } from './Card';
export { Chips, type ChipOption } from './Chips';
export { CopyButton } from './CopyButton';
export { CopyList, type CopyItem } from './CopyList';
export { Field, TextArea, TextInput } from './Field';
export { fieldDescribedBy, inputBorder, inputClass } from './fieldStyles';
export { FileDrop } from './FileDrop';
export { FileList } from './FileList';
export { ErrorNote, Note } from './Notes';
export { PasswordInput } from './PasswordInput';
export { ProgressBar } from './ProgressBar';
export { Segmented, type SegmentOption } from './Segmented';
export { Select, type SelectOption } from './Select';
export { Toggle } from './Toggle';
export { downloadBlob, fileKey, formatBytes, matchesAccept, moveItem } from '../../lib/files';
