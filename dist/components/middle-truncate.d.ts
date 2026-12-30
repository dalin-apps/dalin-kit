import { type ComponentProps } from "react";
export type TruncateSplit = (text: string) => readonly [string, string];
export declare const splitMiddle: TruncateSplit;
export declare function splitExtension(text: string): readonly [string, string];
export type MiddleTruncateProps = Omit<ComponentProps<"span">, "children"> & {
    children: string;
    split?: TruncateSplit;
};
export declare function MiddleTruncate({ children, split, className, onCopy, style, ...props }: MiddleTruncateProps): import("react").JSX.Element;
//# sourceMappingURL=middle-truncate.d.ts.map