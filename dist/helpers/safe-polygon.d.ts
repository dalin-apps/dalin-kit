export type SafePolygonSide = "top" | "bottom" | "left" | "right";
export interface SafePolygonRect {
    readonly left: number;
    readonly right: number;
    readonly top: number;
    readonly bottom: number;
    readonly width: number;
    readonly height: number;
}
export interface SafePolygonPoint {
    readonly x: number;
    readonly y: number;
}
export interface SafePolygonLeaveEvent {
    readonly type: string;
    readonly clientX: number;
    readonly clientY: number;
    readonly target: EventTarget | null;
    readonly relatedTarget: EventTarget | null;
}
export type SafePolygonRegion = "trough" | "polygon" | "outside";
export declare function isPointInSafePolygon(input: {
    readonly point: SafePolygonPoint;
    readonly origin: SafePolygonPoint;
    readonly refRect: SafePolygonRect;
    readonly floatingRect: SafePolygonRect;
    readonly side: SafePolygonSide;
}): SafePolygonRegion;
export declare function trackSafePolygon(options: {
    readonly reference: HTMLElement;
    readonly referenceRect?: SafePolygonRect | undefined;
    readonly floating: HTMLElement;
    readonly side: SafePolygonSide;
    readonly origin: SafePolygonPoint;
    readonly leaveEvent: SafePolygonLeaveEvent;
    readonly hasOpenChild?: () => boolean;
    readonly onLand?: () => void;
    readonly onClose: () => void;
}): {
    active: boolean;
    stop: () => void;
};
//# sourceMappingURL=safe-polygon.d.ts.map