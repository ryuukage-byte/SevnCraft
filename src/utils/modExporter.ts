import JSZip from 'jszip';
import { ModProject } from '../types/mod';
import {
  generateModBinaryFiles,
  generateModSourceFiles,
  type GeneratedFile,
} from './modGenerator';

export type { GeneratedFile };
export { generateModSourceFiles };

export async function exportModAsZip(project: ModProject): Promise<Blob> {
  const zip = new JSZip();
  const textFiles = generateModSourceFiles(project);
  const binaryFiles = generateModBinaryFiles(project);

  for (const f of textFiles) {
    zip.file(f.path, f.content);
  }
  for (const b of binaryFiles) {
    zip.file(b.path, b.bytes);
  }

  return zip.generateAsync({ type: 'blob' });
}
