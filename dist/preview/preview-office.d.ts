import JSZip from "jszip";
import { type Sheet, type Slide } from "./preview-data.js";
export declare function openArchive(bytes: Blob): Promise<JSZip>;
export declare function memberSize(entry: JSZip.JSZipObject): number;
export declare function memberBlob(zip: JSZip, name: string): Promise<Blob>;
export declare function readWorkbook(zip: JSZip): Promise<Sheet[]>;
export declare function readPresentation(zip: JSZip): Promise<Slide[]>;
//# sourceMappingURL=preview-office.d.ts.map