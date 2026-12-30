const CURSOR_SPEED_THRESHOLD = 0.1;
const CURSOR_SPEED_THRESHOLD_SQUARED = CURSOR_SPEED_THRESHOLD * CURSOR_SPEED_THRESHOLD;
const POLYGON_BUFFER = 0.5;
const IDLE_CLOSE_MS = 40;
function hasIntersectingEdge(pointX, pointY, xi, yi, xj, yj) {
    return yi >= pointY !== yj >= pointY && pointX <= ((xj - xi) * (pointY - yi)) / (yj - yi) + xi;
}
function isPointInQuadrilateral(pointX, pointY, x1, y1, x2, y2, x3, y3, x4, y4) {
    let inside = false;
    if (hasIntersectingEdge(pointX, pointY, x1, y1, x2, y2))
        inside = !inside;
    if (hasIntersectingEdge(pointX, pointY, x2, y2, x3, y3))
        inside = !inside;
    if (hasIntersectingEdge(pointX, pointY, x3, y3, x4, y4))
        inside = !inside;
    if (hasIntersectingEdge(pointX, pointY, x4, y4, x1, y1))
        inside = !inside;
    return inside;
}
function isInsideAxisAlignedRect(pointX, pointY, x1, y1, x2, y2) {
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);
    return pointX >= minX && pointX <= maxX && pointY >= minY && pointY <= maxY;
}
function containsTarget(container, target) {
    return target instanceof Node && container.contains(target);
}
export function isPointInSafePolygon(input) {
    const { point, origin, refRect, floatingRect: rect, side } = input;
    const { x, y } = origin;
    const { x: clientX, y: clientY } = point;
    if ((side === "top" && y >= refRect.bottom - 1) ||
        (side === "bottom" && y <= refRect.top + 1) ||
        (side === "left" && x >= refRect.right - 1) ||
        (side === "right" && x <= refRect.left + 1)) {
        return "outside";
    }
    const cursorLeaveFromRight = x > rect.right - rect.width / 2;
    const cursorLeaveFromBottom = y > rect.bottom - rect.height / 2;
    const isFloatingWider = rect.width > refRect.width;
    const isFloatingTaller = rect.height > refRect.height;
    const left = (isFloatingWider ? refRect : rect).left;
    const right = (isFloatingWider ? refRect : rect).right;
    const top = (isFloatingTaller ? refRect : rect).top;
    const bottom = (isFloatingTaller ? refRect : rect).bottom;
    let insideTrough = false;
    switch (side) {
        case "top":
            insideTrough = isInsideAxisAlignedRect(clientX, clientY, left, refRect.top + 1, right, rect.bottom - 1);
            break;
        case "bottom":
            insideTrough = isInsideAxisAlignedRect(clientX, clientY, left, rect.top + 1, right, refRect.bottom - 1);
            break;
        case "left":
            insideTrough = isInsideAxisAlignedRect(clientX, clientY, rect.right - 1, bottom, refRect.left + 1, top);
            break;
        case "right":
            insideTrough = isInsideAxisAlignedRect(clientX, clientY, refRect.right - 1, bottom, rect.left + 1, top);
            break;
    }
    if (insideTrough)
        return "trough";
    let insidePolygon = false;
    switch (side) {
        case "top": {
            const cursorXOffset = isFloatingWider ? POLYGON_BUFFER / 2 : POLYGON_BUFFER * 4;
            const cursorPointOneX = isFloatingWider ? x + cursorXOffset : cursorLeaveFromRight ? x + cursorXOffset : x - cursorXOffset;
            const cursorPointTwoX = isFloatingWider ? x - cursorXOffset : cursorLeaveFromRight ? x + cursorXOffset : x - cursorXOffset;
            const cursorPointY = y + POLYGON_BUFFER + 1;
            const commonYLeft = cursorLeaveFromRight ? rect.bottom - POLYGON_BUFFER : isFloatingWider ? rect.bottom - POLYGON_BUFFER : rect.top;
            const commonYRight = cursorLeaveFromRight
                ? isFloatingWider
                    ? rect.bottom - POLYGON_BUFFER
                    : rect.top
                : rect.bottom - POLYGON_BUFFER;
            insidePolygon = isPointInQuadrilateral(clientX, clientY, cursorPointOneX, cursorPointY, cursorPointTwoX, cursorPointY, rect.left, commonYLeft, rect.right, commonYRight);
            break;
        }
        case "bottom": {
            const cursorXOffset = isFloatingWider ? POLYGON_BUFFER / 2 : POLYGON_BUFFER * 4;
            const cursorPointOneX = isFloatingWider ? x + cursorXOffset : cursorLeaveFromRight ? x + cursorXOffset : x - cursorXOffset;
            const cursorPointTwoX = isFloatingWider ? x - cursorXOffset : cursorLeaveFromRight ? x + cursorXOffset : x - cursorXOffset;
            const cursorPointY = y - POLYGON_BUFFER;
            const commonYLeft = cursorLeaveFromRight ? rect.top + POLYGON_BUFFER : isFloatingWider ? rect.top + POLYGON_BUFFER : rect.bottom;
            const commonYRight = cursorLeaveFromRight ? (isFloatingWider ? rect.top + POLYGON_BUFFER : rect.bottom) : rect.top + POLYGON_BUFFER;
            insidePolygon = isPointInQuadrilateral(clientX, clientY, cursorPointOneX, cursorPointY, cursorPointTwoX, cursorPointY, rect.left, commonYLeft, rect.right, commonYRight);
            break;
        }
        case "left": {
            const cursorYOffset = isFloatingTaller ? POLYGON_BUFFER / 2 : POLYGON_BUFFER * 4;
            const cursorPointOneY = isFloatingTaller ? y + cursorYOffset : cursorLeaveFromBottom ? y + cursorYOffset : y - cursorYOffset;
            const cursorPointTwoY = isFloatingTaller ? y - cursorYOffset : cursorLeaveFromBottom ? y + cursorYOffset : y - cursorYOffset;
            const cursorPointX = x + POLYGON_BUFFER + 1;
            const commonXTop = cursorLeaveFromBottom ? rect.right - POLYGON_BUFFER : isFloatingTaller ? rect.right - POLYGON_BUFFER : rect.left;
            const commonXBottom = cursorLeaveFromBottom
                ? isFloatingTaller
                    ? rect.right - POLYGON_BUFFER
                    : rect.left
                : rect.right - POLYGON_BUFFER;
            insidePolygon = isPointInQuadrilateral(clientX, clientY, commonXTop, rect.top, commonXBottom, rect.bottom, cursorPointX, cursorPointOneY, cursorPointX, cursorPointTwoY);
            break;
        }
        case "right": {
            const cursorYOffset = isFloatingTaller ? POLYGON_BUFFER / 2 : POLYGON_BUFFER * 4;
            const cursorPointOneY = isFloatingTaller ? y + cursorYOffset : cursorLeaveFromBottom ? y + cursorYOffset : y - cursorYOffset;
            const cursorPointTwoY = isFloatingTaller ? y - cursorYOffset : cursorLeaveFromBottom ? y + cursorYOffset : y - cursorYOffset;
            const cursorPointX = x - POLYGON_BUFFER;
            const commonXTop = cursorLeaveFromBottom ? rect.left + POLYGON_BUFFER : isFloatingTaller ? rect.left + POLYGON_BUFFER : rect.right;
            const commonXBottom = cursorLeaveFromBottom
                ? isFloatingTaller
                    ? rect.left + POLYGON_BUFFER
                    : rect.right
                : rect.left + POLYGON_BUFFER;
            insidePolygon = isPointInQuadrilateral(clientX, clientY, cursorPointX, cursorPointOneY, cursorPointX, cursorPointTwoY, commonXTop, rect.top, commonXBottom, rect.bottom);
            break;
        }
    }
    return insidePolygon ? "polygon" : "outside";
}
export function trackSafePolygon(options) {
    const { reference, floating, side, origin, hasOpenChild, onLand, onClose } = options;
    const doc = reference.ownerDocument;
    const moveEventName = options.leaveEvent.type.startsWith("pointer") ? "pointermove" : "mousemove";
    let active = true;
    let listenerAttached = false;
    let lastX = null;
    let lastY = null;
    let lastCursorTime = performance.now();
    let timeoutId = null;
    const clearTimer = () => {
        if (timeoutId !== null) {
            clearTimeout(timeoutId);
            timeoutId = null;
        }
    };
    const stop = () => {
        if (!active)
            return;
        active = false;
        clearTimer();
        if (listenerAttached) {
            doc.removeEventListener(moveEventName, onMove);
            listenerAttached = false;
        }
    };
    const land = () => {
        if (!active)
            return;
        stop();
        onLand?.();
    };
    const close = () => {
        if (!active)
            return;
        stop();
        onClose();
    };
    const closeIfNoOpenChild = () => {
        if (!hasOpenChild?.())
            close();
    };
    const isCursorMovingSlowly = (nextX, nextY) => {
        const currentTime = performance.now();
        const elapsedTime = currentTime - lastCursorTime;
        if (lastX === null || lastY === null || elapsedTime === 0) {
            lastX = nextX;
            lastY = nextY;
            lastCursorTime = currentTime;
            return false;
        }
        const deltaX = nextX - lastX;
        const deltaY = nextY - lastY;
        const distanceSquared = deltaX * deltaX + deltaY * deltaY;
        const thresholdSquared = elapsedTime * elapsedTime * CURSOR_SPEED_THRESHOLD_SQUARED;
        lastX = nextX;
        lastY = nextY;
        lastCursorTime = currentTime;
        return distanceSquared < thresholdSquared;
    };
    const evaluate = (event) => {
        clearTimer();
        if (!active)
            return;
        const isLeave = event.type === "mouseleave" || event.type === "pointerleave";
        if (!isLeave && (containsTarget(floating, event.target) || containsTarget(reference, event.target))) {
            land();
            return;
        }
        if (isLeave && containsTarget(floating, event.relatedTarget)) {
            land();
            return;
        }
        if (hasOpenChild?.())
            return;
        const refRect = options.referenceRect ?? reference.getBoundingClientRect();
        const floatingRect = floating.getBoundingClientRect();
        const region = isPointInSafePolygon({
            point: { x: event.clientX, y: event.clientY },
            origin,
            refRect,
            floatingRect,
            side,
        });
        if (region === "trough")
            return;
        if (!isLeave && isCursorMovingSlowly(event.clientX, event.clientY)) {
            closeIfNoOpenChild();
            return;
        }
        if (region === "outside") {
            closeIfNoOpenChild();
            return;
        }
        timeoutId = setTimeout(closeIfNoOpenChild, IDLE_CLOSE_MS);
    };
    const onMove = (event) => {
        evaluate({
            type: event.type,
            clientX: event.clientX,
            clientY: event.clientY,
            target: event.target,
            relatedTarget: event.relatedTarget,
        });
    };
    evaluate(options.leaveEvent);
    if (active) {
        doc.addEventListener(moveEventName, onMove);
        listenerAttached = true;
    }
    return { active, stop };
}
//# sourceMappingURL=safe-polygon.js.map